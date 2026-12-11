import { currentUserId } from "../../../../../../packages/auth/src/index";
export const dynamic = "force-dynamic";
export async function POST(_request: Request) {
  const userId = await currentUserId();
  return Response.json({ error: userId ? { code: "NOT_FOUND", message: "Resource not found" } : { code: "UNAUTHENTICATED", message: "Sign in to continue." } }, { status: userId ? 404 : 401, headers: { "Cache-Control": "no-store" } });
}
