import { getBakeryProductImage } from "@project/domain";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ businessId: string }> }) {
  const { businessId } = await params;
  const photoRef = new URL(request.url).searchParams.get("photo");
  if (!photoRef || !photoRef.startsWith(`bakery-products/${businessId}/`)) return new Response(null, { status: 404 });
  try {
    const image = await getBakeryProductImage(businessId, photoRef);
    return new Response(new Blob([image.data as Uint8Array<ArrayBuffer>]), {
      headers: {
        "Content-Type": image.contentType,
        "Cache-Control": "no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response(null, { status: 404 });
  }
}
