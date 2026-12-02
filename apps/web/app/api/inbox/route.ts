import { currentUserId } from "../../../../../packages/auth/src/index";
import { getWorkspaceInbox, InboxQuery } from "../../../../../packages/domain/src/workspace-inbox";
import { failure, privateJson, safeFailure } from "../change-requests/helpers";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const userId = await currentUserId();
  if (!userId) return failure("UNAUTHENTICATED", "Sign in first.", 401);
  const query = new URL(request.url).searchParams;
  const beforeAt = query.get("beforeAt"), beforeId = query.get("beforeId");
  if (query.has("unread") && !["true", "false"].includes(query.get("unread")!))
    return failure("VALIDATION", "Choose All or Unread notifications.", 400);
  const parsed = InboxQuery.safeParse({ unread: query.get("unread") === "true",
    ...(beforeAt !== null || beforeId !== null ? { before: { at: beforeAt, id: beforeId } } : {}) });
  if (!parsed.success) return failure("VALIDATION", "Invalid notification page.", 400);
  try { return privateJson(await getWorkspaceInbox(userId, parsed.data)); }
  catch (error) { return safeFailure(error); }
}
