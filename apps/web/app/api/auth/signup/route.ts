// Standard self-registration is retired; developers provision client websites.
export const dynamic = "force-dynamic";
export async function POST(_request: Request) {
  return Response.json({ error: { code: "NOT_FOUND", message: "Resource not found" } }, { status: 404, headers: { "Cache-Control": "no-store" } });
}
