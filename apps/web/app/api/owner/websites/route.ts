import { currentUserId } from "../../../../../../packages/auth/src/index";
import { OwnerWebsite, createLocalOwnerWebsite, isLocalOwnerSignupEnabled, apiError } from "../../../../../../packages/domain/src/index";
import { rejectCrossOrigin } from "../../auth/helpers";

export const dynamic = "force-dynamic";
const failure = (code: string, message: string, status: number) => Response.json({ error: { code, message } }, { status, headers: { "Cache-Control": "no-store" } });
export async function POST(req: Request) {
  const userId = await currentUserId();
  if (!userId) return failure("UNAUTHENTICATED", "Sign in to create a website.", 401);
  if (!isLocalOwnerSignupEnabled()) return failure("NOT_FOUND", "Resource not found", 404);
  const rejected = rejectCrossOrigin(req); if (rejected) return rejected;
  const raw = await req.text();
  if (new TextEncoder().encode(raw).byteLength > 16384) return failure("PAYLOAD_TOO_LARGE", "Website details are too large.", 413);
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return failure("BAD_JSON", "Body must be valid JSON.", 400); }
  const parsed = OwnerWebsite.safeParse(body);
  if (!parsed.success) return failure("VALIDATION", parsed.error.issues[0]?.message ?? "Review your website details.", 400);
  try {
    const created = await createLocalOwnerWebsite(userId, parsed.data);
    return Response.json({ redirectTo: `/subscription?businessId=${encodeURIComponent(created.business.id)}` }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) { const mapped = apiError(error); return failure(mapped.code, mapped.message, mapped.status); }
}
