import { isSameOrigin } from "../../../request-origin";
import { currentUserId } from "@project/auth";
import { getBakeryOwner } from "@project/domain";
import { MAX_WEBSITE_IMAGE_BYTES, uploadBakeryProductImage, websiteImageExtension } from "@project/services";

export const dynamic = "force-dynamic";

export async function POST(request: Request, { params }: { params: Promise<{ businessId: string }> }) {
  const userId = await currentUserId();
  if (!userId) return Response.json({ error: { code: "UNAUTHENTICATED", message: "Sign in to continue." } }, { status: 401 });
  if (!isSameOrigin(request)) {
    return Response.json({ error: { code: "FORBIDDEN", message: "Upload the image from the product form." } }, { status: 403 });
  }
  try {
    const { businessId } = await params;
    await getBakeryOwner(userId, businessId);
    const contentType = request.headers.get("content-type") ?? "";
    if (!contentType.toLowerCase().startsWith("multipart/form-data;")) {
      return Response.json({ error: { code: "VALIDATION", message: "Choose a JPG, PNG, or WebP image." } }, { status: 400 });
    }
    const body = await request.formData();
    const file = body.get("image");
    if (typeof file === "string" || !file) {
      return Response.json({ error: { code: "VALIDATION", message: "Choose a product image." } }, { status: 400 });
    }
    if (file.size > MAX_WEBSITE_IMAGE_BYTES) {
      return Response.json({ error: { code: "PAYLOAD_TOO_LARGE", message: "Product images must be 5 MB or smaller." } }, { status: 413 });
    }
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!websiteImageExtension(file.type, bytes)) {
      return Response.json({ error: { code: "VALIDATION", message: "Use a valid JPG, PNG, or WebP image no larger than 5 MB." } }, { status: 400 });
    }
    const imageRef = await uploadBakeryProductImage(businessId, file.type, bytes);
    return Response.json({ imageRef }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const code = typeof error === "object" && error && "code" in error ? String((error as { code: unknown }).code) : "INTERNAL";
    if (code === "NOT_FOUND") return Response.json({ error: { code: "NOT_FOUND", message: "Business or resource not found." } }, { status: 404 });
    if (code === "CONFLICT") return Response.json({ error: { code: "CONFLICT", message: "Unable to upload this product image." } }, { status: 409 });
    return Response.json({ error: { code: "INTERNAL", message: "Unable to upload the product image." } }, { status: 500 });
  }
}
