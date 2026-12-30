// Lets tests import the app's TypeScript: "@/x", imports without an extension, and a fake database.
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { fileURLToPath } from "node:url";

const SRC = new URL("../src/", import.meta.url);

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === "@/lib/supabase/admin") {
      return next(new URL("./fake-admin.mjs", import.meta.url).href, context);
    }
    if (specifier === "next/server") return next("next/server.js", context);
    const url = specifier.startsWith("@/")
      ? new URL(specifier.slice(2), SRC)
      : /^\.{1,2}\//.test(specifier) && context.parentURL?.startsWith(SRC.href)
        ? new URL(specifier, context.parentURL)
        : null;
    if (url && existsSync(fileURLToPath(`${url.href}.ts`))) return next(`${url.href}.ts`, context);
    return next(url?.href ?? specifier, context);
  },
});
