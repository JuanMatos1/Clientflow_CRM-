import { currentUserId } from "../../../../../../packages/auth/src/index";
import { getChangeInquiry } from "../../../../../../packages/domain/src/change-inquiries";
import { failure, privateJson, safeFailure } from "../helpers";
export const dynamic = "force-dynamic";
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const userId = await currentUserId();
  if (!userId) return failure("UNAUTHENTICATED", "Sign in first.", 401);
  try { return privateJson(await getChangeInquiry(userId, (await params).id)); }
  catch (error) { return safeFailure(error); }
}
