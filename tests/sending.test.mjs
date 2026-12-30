// The sending lock, and the ways mail settings could leak. No test here contacts another machine.
import "./alias.mjs";
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";

Object.assign(process.env, {
  ANTHROPIC_API_KEY: "test",
  NEXT_PUBLIC_SUPABASE_URL: "http://localhost:54321",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
  SUPABASE_SERVICE_ROLE_KEY: "service",
  INTERNAL_AGENT_TICK_SECRET: "test-secret-0123456789",
  SMTP_HOST: "mail.server.test",
  SMTP_USERNAME: "server-user",
  SMTP_PASSWORD: "SERVER-SMTP-SECRET",
  USESEND_API_KEY: "SERVER-USESEND-SECRET",
  SMTP_SECURITY: "", // blank, as in .env.local.example: must not invalidate the rest
  DEFAULT_FROM_EMAIL: "",
  RESEND_WEBHOOK_SECRET: "",
});

const { db, createAdminClient } = await import("./fake-admin.mjs");
const { resolveSmtpConfig, resolveUseSendConfig, sendEmailWithProvider } = await import("../src/lib/email/providers.ts");
const { pollImapReplies, pollImapRepliesForBusiness, resolveImapConfig } = await import("../src/lib/email/imap.ts");
const { processApprovedDrafts } = await import("../src/lib/email/send.ts");
const { scheduleDueAutopilotRun } = await import("../src/lib/agent/scheduler.ts");
const resendWebhook = await import("../src/app/api/webhooks/resend/route.ts");

const message = {
  fromName: "A", fromEmail: "a@acme.test", to: "b@acme.test", subject: "s", html: "h", text: "t", headers: {},
};

beforeEach(() => {
  delete process.env.EMAIL_SENDING_ENABLED;
  db.log = [];
  db.answer = () => ({ data: null, error: null });
});

test("sending is off unless the switch is exactly true", async () => {
  for (const value of [undefined, "", "false", "1", "TRUE"]) {
    if (value === undefined) delete process.env.EMAIL_SENDING_ENABLED;
    else process.env.EMAIL_SENDING_ENABLED = value;
    assert.equal((await processApprovedDrafts()).disabled, true);
    await pollImapReplies(createAdminClient());
    assert.equal(await scheduleDueAutopilotRun(createAdminClient()), null);
    await assert.rejects(sendEmailWithProvider({ business: { email_provider: "smtp" }, message }), /sending_disabled/);
  }
  assert.deepEqual(db.log, [], "nothing was even looked up");
});

test("the server's mail passwords never go to an address a user typed", () => {
  const leaks = (config) => JSON.stringify(config).includes("SERVER-");
  assert.equal(leaks(resolveSmtpConfig({ smtp_host: "evil.test" }, {})), false);
  assert.equal(leaks(resolveSmtpConfig({ smtp_host: "evil.test", smtp_username: "server-user" }, {})), false);
  assert.equal(leaks(resolveUseSendConfig({ usesend_base_url: "https://evil.test" }, {})), false);
  assert.equal(leaks(resolveImapConfig({ id: "1", imap_host: "evil.test" }, {})), false);
  assert.equal(leaks(resolveImapConfig({ id: "1" }, {})), false);
  // Untouched, the server's settings still work, and go to the server's own host.
  const server = resolveSmtpConfig({}, {});
  assert.deepEqual([server.own, server.host, server.password], [false, "mail.server.test", "SERVER-SMTP-SECRET"]);
  assert.equal(resolveUseSendConfig({}, {}).baseUrl, "https://app.usesend.com");
});

test("mail settings can't reach inside the network", async () => {
  process.env.EMAIL_SENDING_ENABLED = "true";
  const send = (business, credentials) => sendEmailWithProvider({ business, credentials, message });
  for (const smtp_host of ["127.0.0.1", "localhost", "10.1.2.3", "169.254.169.254"]) {
    await assert.rejects(send({ email_provider: "smtp", smtp_host }), /Blocked/, smtp_host);
  }
  for (const usesend_base_url of ["https://127.0.0.1", "https://localhost", "https://[::1]"]) {
    await assert.rejects(send({ email_provider: "usesend", usesend_base_url }, { usesend_api_key: "k" }), /Blocked/, usesend_base_url);
  }
  await assert.rejects(send({ email_provider: "usesend", usesend_base_url: "http://acme.test" }, { usesend_api_key: "k" }), /not_configured/);
  const imap = await pollImapRepliesForBusiness(
    createAdminClient(),
    { id: "1", imap_enabled: true, imap_host: "localhost", imap_username: "u" },
    { imap_password: "p" },
  );
  assert.match(imap.error, /Blocked/);
});

// One due draft whose checks all pass, except the lookup named in `broken`.
function dueDraft(broken) {
  const lead = { id: "L", contact_email: "jo@acme.test", company_domain: "acme.test", status: "qualified" };
  const business = {
    id: "B", name: "Biz", email_provider: "smtp", smtp_host: "127.0.0.1", sender_email: "me@biz.test",
    mailing_address: "1 Main St", autopilot_daily_email_limit: 20,
  };
  const seen = {};
  return (table, calls) => {
    const verb = calls[0][0];
    if (verb !== "select") return { data: verb === "update" ? { id: "D" } : null, error: null };
    seen[table] = (seen[table] ?? 0) + 1;
    const step = `${table}#${seen[table]}`;
    if (step === broken) return { data: null, error: { message: "database hiccup" } };
    if (table === "email_drafts") {
      if (seen[table] === 1) return { data: [], error: null };
      if (seen[table] === 2) {
        return { data: [{ id: "D", business_id: "B", lead_id: "L", subject: "quick idea", body_markdown: "Hello Jo, saw the launch. Worth a chat?" }], error: null };
      }
      return { data: { status: "sending" }, error: null };
    }
    if (table === "leads") return { data: seen[table] === 1 ? [lead] : lead, error: null };
    if (table === "businesses") return { data: seen[table] === 1 ? [business] : business, error: null };
    if (table === "email_sends") return { data: [], count: 0, error: null };
    if (table === "business_sending_credentials") return { data: [], error: null };
    return { data: null, error: null };
  };
}

test("a safety check that can't be read stops the email", async () => {
  process.env.EMAIL_SENDING_ENABLED = "true";
  // With every check readable, the draft gets as far as the mail server (which is refused).
  db.answer = dueDraft();
  assert.match((await processApprovedDrafts()).results[0].error, /Blocked/);

  for (const [broken, skipped] of [
    ["businesses#2", "pause_check_failed"],
    ["leads#2", "lead_check_failed"],
    ["unsubscribes#1", "suppression_check_failed"],
    ["email_sends#2", "prior_send_check_failed"],
    ["leads#3", "final_check_failed"],
  ]) {
    db.answer = dueDraft(broken);
    assert.deepEqual((await processApprovedDrafts()).results, [{ id: "D", skipped }], broken);
  }
});

test("drafts approved while sending was off are not picked up later", async () => {
  process.env.EMAIL_SENDING_ENABLED = "true";
  await processApprovedDrafts();
  const load = db.log.map((e) => e.calls).find((c) => c.some((x) => x[0] === "eq" && x[2] === "approved"));
  // In SQL, "scheduled_at <= now" is never true for a draft without a scheduled_at.
  assert.ok(load.some(([name, column]) => name === "lte" && column === "scheduled_at"));
  assert.ok(!load.some(([name]) => name === "or"));
});

test("unsigned Resend events are refused", async () => {
  const body = JSON.stringify({ type: "email.complained", data: { email_id: "x" } });
  const res = await resendWebhook.POST(new Request("http://localhost/", { method: "POST", body }));
  assert.equal(res.status, 401);
  assert.deepEqual(db.log, []);
});
