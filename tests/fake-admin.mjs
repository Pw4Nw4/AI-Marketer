// Stands in for the Supabase client. `answer(table, calls)` returns { data, error, count }.
export const db = { log: [], answer: () => ({ data: null, error: null }) };

export function createAdminClient() {
  return {
    from(table) {
      const calls = [];
      const query = new Proxy({}, {
        get(_, name) {
          if (name === "then") {
            const entry = { table, calls };
            db.log.push(entry);
            const result = Promise.resolve(db.answer(table, calls));
            return result.then.bind(result);
          }
          return (...args) => { calls.push([name, ...args]); return query; };
        },
      });
      return query;
    },
  };
}
