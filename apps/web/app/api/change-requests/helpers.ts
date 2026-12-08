import { isSameOrigin } from "../request-origin";
/* Safe private conversation API responses; messages and raw failures are never logged. */
import { apiError } from "../../../../../packages/domain/src/errors";

export function failure(code: string, message: string, status: number) {
  return Response.json({ error: { code, message } }, { status, headers: {
    "Cache-Control": "no-store", ...(status === 429 ? { "Retry-After": "900" } : {}),
  } });
}
export async function parsePrivateBody<T>(request: Request, schema: {
  safeParse(value: unknown): { success: true; data: T } | { success: false; error: { issues: Array<{ message: string }> } };
}): Promise<{ data: T } | { response: Response }> {
  if (!isSameOrigin(request))
    return { response: failure("FORBIDDEN", "Submit this request from the application.", 403) };
  const raw = await request.text();
  if (new TextEncoder().encode(raw).byteLength > 16384)
    return { response: failure("PAYLOAD_TOO_LARGE", "Message is too large.", 413) };
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return { response: failure("BAD_JSON", "Body must be valid JSON.", 400) }; }
  const parsed = schema.safeParse(body);
  if (!parsed.success) return { response: failure("VALIDATION", parsed.error.issues[0]?.message ?? "Check your message.", 400) };
  return { data: parsed.data };
}
export function safeFailure(error: unknown) {
  const mapped = apiError(error);
  return failure(mapped.code, mapped.message, mapped.status);
}
export const privateJson = (value: unknown) => Response.json(value, { headers: { "Cache-Control": "no-store" } });
