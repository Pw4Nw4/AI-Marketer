import { Resend } from "resend";
import { env } from "@/lib/env";

let _client: Resend | null = null;

export function resend(): Resend {
  if (!env.RESEND_API_KEY) {
    throw new Error("RESEND_API_KEY not set");
  }
  if (!_client) _client = new Resend(env.RESEND_API_KEY);
  return _client;
}
