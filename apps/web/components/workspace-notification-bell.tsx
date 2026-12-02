import { currentUserId } from "../../../packages/auth/src/index";
import { getWorkspaceInbox } from "../../../packages/domain/src/workspace-inbox";
import { WorkspaceNotificationLink } from "./workspace-notification-link";
import { DomainError } from "../../../packages/domain/src/errors";
export async function WorkspaceNotificationBell({ userId }: { userId?: string }) {
  const id = userId ?? await currentUserId();
  if (!id) return null;
  let inbox;
  try { inbox = await getWorkspaceInbox(id); }
  catch (error) { if (error instanceof DomainError && error.code === "NOT_FOUND") return null; throw error; }
  return <WorkspaceNotificationLink initialCount={inbox.unreadCount} />;
}
