import { currentUserId } from "../../../../../../packages/auth/src/index";
import { InboxRead, markWorkspaceInboxRead } from "../../../../../../packages/domain/src/workspace-inbox";
import { failure, parsePrivateBody, privateJson, safeFailure } from "../../change-requests/helpers";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const userId = await currentUserId();
  if (!userId) return failure("UNAUTHENTICATED", "Sign in first.", 401);
  const parsed = await parsePrivateBody(request, InboxRead);
  if ("response" in parsed) return parsed.response;
  try { await markWorkspaceInboxRead(userId, parsed.data); return privateJson({ ok: true }); }
  catch (error) { return safeFailure(error); }
}
