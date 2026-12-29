// Applies every migration, in order, to an in-memory Postgres. Run: npm test
import { PGlite } from "@electric-sql/pglite";
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";

const DIR = new URL("../supabase/migrations/", import.meta.url);

// Stand-ins for what Supabase provides and PGlite doesn't.
const SUPABASE_STUBS = `
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema auth; create schema extensions; create schema cron; create schema vault;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable
    as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
  grant usage on schema auth to authenticated;
  -- Supabase lets everyone run new functions unless a migration takes that away by name.
  alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
  create table cron.job (jobname text, command text);
  create function cron.schedule(a text, b text, c text) returns void language sql
    as $$ insert into cron.job values (a, c) $$;
`;

async function migratedDb() {
  const db = new PGlite();
  await db.exec(SUPABASE_STUBS);
  for (const f of fs.readdirSync(DIR).filter((f) => f.endsWith(".sql")).sort()) {
    const sql = fs.readFileSync(new URL(f, DIR), "utf8").replace(/create extension[^;]*;/g, "");
    await db.exec(sql).catch((e) => {
      throw new Error(`${f}: ${e.message}`);
    });
  }
  return db;
}

test("migrations apply, unsubscribe upserts, sending is not scheduled", async () => {
  const db = await migratedDb();
  const u = "00000000-0000-0000-0000-000000000001";
  const b = "00000000-0000-0000-0000-000000000002";
  await db.exec(`insert into auth.users values ('${u}');
    insert into businesses (id, owner_id, name) values ('${b}', '${u}', 'Test');`);

  const unsub = `insert into unsubscribes (business_id, email, token) values ('${b}', 'a@example.com', $1)
    on conflict (business_id, email) do update set token = excluded.token`;
  await db.query(unsub, ["one"]);
  await db.query(unsub, ["two"]); // opting out twice must not error
  const { rows } = await db.query("select token from unsubscribes");
  assert.deepEqual(rows, [{ token: "two" }]);

  const jobs = await db.query("select jobname from cron.job");
  assert.deepEqual(jobs.rows, [{ jobname: "agent-tick" }]);
});

test("users reach only their own rows, visitors reach nothing", async () => {
  const db = await migratedDb();
  const [a, b] = ["00000000-0000-0000-0000-00000000000a", "00000000-0000-0000-0000-00000000000b"];
  await db.exec(`insert into auth.users values ('${a}'), ('${b}');
    insert into businesses (owner_id, name) values ('${b}', 'Someone else');`);

  await db.exec(`set role authenticated; set test.uid = '${a}';`);
  await db.exec(`insert into businesses (owner_id, name) values ('${a}', 'Mine')`);
  assert.deepEqual((await db.query("select name from businesses")).rows, [{ name: "Mine" }]);
  await assert.rejects(db.exec(`insert into businesses (owner_id, name) values ('${b}', 'x')`));

  await db.exec("reset role; set role anon;");
  await assert.rejects(db.query("select * from businesses"), /permission denied/);

  await db.exec("reset role; set role service_role;");
  assert.equal((await db.query("select * from businesses")).rows.length, 2);
  await db.query("select * from agent_run_steps");
});

test("only the server can touch mail passwords, opt-outs and replies", async () => {
  const db = await migratedDb();
  for (const role of ["anon", "authenticated"]) {
    const { rows } = await db.query(
      `select p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace
       and p.proname <> 'user_owns_business' -- only answers about the caller
       and p.prosecdef and p.prorettype <> 'trigger'::regtype and has_function_privilege($1, p.oid, 'execute')`,
      [role],
    );
    assert.deepEqual(rows, [], role);
    await db.exec(`set role ${role}`);
    await assert.rejects(db.query("select * from business_sending_credentials"), /permission denied/);
    await db.exec("reset role");
  }
  await db.exec("set role service_role");
  await db.query("select * from business_sending_credentials");
});
