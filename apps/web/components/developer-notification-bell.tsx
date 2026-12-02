import { getWorkspaceInbox } from "../../../packages/domain/src/workspace-inbox";
import { WorkspaceNotificationLink } from "./workspace-notification-link";

export async function DeveloperNotificationBell({ developerId }: { developerId: string }) {
  const inbox = await getWorkspaceInbox(developerId);
  return <WorkspaceNotificationLink initialCount={inbox.unreadCount} />;
}
