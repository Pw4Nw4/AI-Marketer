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
  DEFAULT_FROM_EMAIL: z.string().email().default("hello@example.com"),
  DEFAULT_FROM_NAME: z.string().default("AI Marketer"),

  NEXT_PUBLIC_APP_URL: z.string().url().default("http://localhost:3000"),
  INTERNAL_AGENT_TICK_SECRET: z.string().min(8).default("dev-secret-change-me"),
});

const parsed = schema.safeParse(process.env);

if (!parsed.success) {
  console.error("❌ Invalid environment variables:", parsed.error.flatten().fieldErrors);
  throw new Error("Invalid environment variables. See .env.local.example.");
}

export const env = parsed.data;

export function searchProvider(): "serper" | "tavily" | null {
  if (env.SERPER_API_KEY) return "serper";
  if (env.TAVILY_API_KEY) return "tavily";
  return null;
}
