import { currentUserId } from "../../../../../../packages/auth/src/index";
import { ChangeInquiryReply, replyToChangeInquiry } from "../../../../../../packages/domain/src/change-inquiries";
import { failure, parsePrivateBody, privateJson, safeFailure } from "../helpers";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const userId = await currentUserId();
  if (!userId) return failure("UNAUTHENTICATED", "Sign in first.", 401);
  const parsed = await parsePrivateBody(request, ChangeInquiryReply);
  if ("response" in parsed) return parsed.response;
  try { return privateJson(await replyToChangeInquiry(userId, parsed.data)); }
  catch (error) { return safeFailure(error); }
}
