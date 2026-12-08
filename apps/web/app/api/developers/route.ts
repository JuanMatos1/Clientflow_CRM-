// Main-only account directory and invitations; never a public registration route.
import { currentUserId } from "../../../../../packages/auth/src/index";
import { CreateDeveloperAccount, createDeveloperAccount, listDeveloperAccounts, requireMainDeveloper, regenerateDeveloperSetup } from "../../../../../packages/domain/src/developer-accounts";
import { apiError } from "../../../../../packages/domain/src/errors";
import { rejectCrossOrigin } from "../auth/helpers";

export const dynamic = "force-dynamic";
const fail = (code: string, message: string, status: number) => Response.json({ error: { code, message } }, { status, headers: { "Cache-Control": "no-store" } });
const result = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
export async function GET() {
  const actor = await currentUserId();
  if (!actor) return fail("UNAUTHENTICATED", "Sign in to continue.", 401);
  try { return result(await listDeveloperAccounts(actor)); }
  catch (error) { const mapped = apiError(error); return fail(mapped.code, mapped.message, mapped.status); }
}
async function write(request: Request, regenerate: boolean) {
  const actor = await currentUserId();
  if (!actor) return fail("UNAUTHENTICATED", "Sign in to continue.", 401);
  try {
    await requireMainDeveloper(actor);
    const rejected = rejectCrossOrigin(request); if (rejected) return rejected;
    const raw = await request.text();
    if (new TextEncoder().encode(raw).length > 4096) return fail("PAYLOAD_TOO_LARGE", "Account details are too large.", 413);
    let body: unknown;
    try { body = JSON.parse(raw); } catch { return fail("BAD_JSON", "Body must be valid JSON.", 400); }
    if (regenerate) {
      if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).join() !== "id" || !("id" in body) || typeof body.id !== "string" || !body.id || body.id.length > 128) return fail("VALIDATION", "A developer account ID is required.", 400);
      return result(await regenerateDeveloperSetup(actor, body.id));
    }
    const parsed = CreateDeveloperAccount.safeParse(body);
    if (!parsed.success) return fail("VALIDATION", parsed.error.issues[0]?.message ?? "Review the account details.", 400);
    return result(await createDeveloperAccount(actor, parsed.data), 201);
  } catch (error) {
    const mapped = apiError(error); return fail(mapped.code, mapped.message, mapped.status);
  }
}
export async function POST(request: Request) { return write(request, false); }
export async function PATCH(request: Request) { return write(request, true); }
