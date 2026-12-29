import { z } from "zod";

const schema = z.object({
  ANTHROPIC_API_KEY: z.string().min(1),
  ANTHROPIC_MODEL_PRIMARY: z.string().default("claude-opus-4-7"),
  ANTHROPIC_MODEL_CHEAP: z.string().default("claude-haiku-4-5"),

  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),

  SERPER_API_KEY: z.string().optional(),
  TAVILY_API_KEY: z.string().optional(),

  RESEND_API_KEY: z.string().optional(),
  RESEND_WEBHOOK_SECRET: z.string().optional(),
  USESEND_API_KEY: z.string().optional(),
  USESEND_BASE_URL: z.string().url().optional(),
  USESEND_WEBHOOK_SECRET: z.string().optional(),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.string().optional(),
  SMTP_SECURITY: z.enum(["tls", "starttls", "none"]).optional(),
  SMTP_USERNAME: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  REPLY_WEBHOOK_SECRET: z.string().optional(),
  IMAP_HOST: z.string().optional(),
  IMAP_PORT: z.string().optional(),
  IMAP_SECURITY: z.enum(["tls", "starttls", "none"]).optional(),
  IMAP_USERNAME: z.string().optional(),
  IMAP_PASSWORD: z.string().optional(),
  DEFAULT_FROM_EMAIL: z.string().email().default("hello@example.com"),
  DEFAULT_FROM_NAME: z.string().default("F09 Reach"),

  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  INTERNAL_AGENT_TICK_SECRET: z.string().min(8).default("dev-secret-change-me"),
});

type Env = z.infer<typeof schema>;

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  console.error("❌ Invalid environment variables:", parsed.error.flatten().fieldErrors);
}

/**
 * Validation runs once at import time, but reading a missing value throws only
 * when server code actually needs it. This keeps the public landing, login, and
 * signup screens usable while a new deployment has no backend keys yet.
 */
const missingEnv = new Proxy({} as Env, {
  get(_target, prop) {
    throw new Error(
      "Environment variables are not configured. Copy .env.local.example to .env.local and fill in the required keys, or set them in your hosting provider.",
    );
  },
});

export const env: Env = parsed.success ? parsed.data : missingEnv;

/** Read an optional env value without throwing when the server has no keys yet. */
export function getEnvValue<K extends keyof Env>(key: K): Env[K] | undefined {
  if (!parsed.success) return undefined;
  return parsed.data[key];
}

export function searchProvider(): "serper" | "tavily" | null {
  if (!parsed.success) return null;
  if (parsed.data.SERPER_API_KEY) return "serper";
  if (parsed.data.TAVILY_API_KEY) return "tavily";
  return null;
}
