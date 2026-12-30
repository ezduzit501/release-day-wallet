import "server-only";
import { ConfigError } from "./operator";

export function json(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function fail(message: string, status = 400, extra: Record<string, unknown> = {}): Response {
  return json({ error: message, ...extra }, status);
}

export function errorResponse(e: unknown): Response {
  if (e instanceof ConfigError) return fail(e.message, 503);
  const message = e instanceof Error ? e.message : String(e);
  return fail(message, 500);
}

export async function readJson<T>(req: Request, maxBytes = 16_000): Promise<T> {
  const text = await req.text();
  if (text.length > maxBytes) throw new Error("Request body too large.");
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error("Request body must be JSON.");
  }
}
