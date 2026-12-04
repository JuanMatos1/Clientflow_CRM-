"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import type { BakeryDeliveryData } from "../../../packages/domain/src/bakery";
import { money, orderLabels, shopFetch } from "./bakery-shared";
import "./bakery.css";

type Product = { id?: string; name: string; description: string; priceCents: number; stock: number; active: boolean; displayOrder: number; sectionName: string; photoRef: string };
type Photo = { ref: string; url: string; label: string };
const emptyProduct: Product = { name: "", description: "", priceCents: 500, stock: 0, active: true, displayOrder: 0, sectionName: "", photoRef: "" };
function useSave(businessId: string) {
  const router = useRouter(), [pending, setPending] = useState(false), [message, setMessage] = useState("");
  return { pending, message, save: async (action: string, value: unknown) => {
    setPending(true); setMessage("");
    try { await shopFetch(`/api/bakery/${businessId}`, { action, value }); setMessage("Saved successfully."); router.refresh(); return true; }
    catch (error) { setMessage(error instanceof Error ? error.message : "Unable to save. Try again."); return false; }
    finally { setPending(false); }
  } };
}
function ProductForm({ businessId, initial, photos, sections }: { businessId: string; initial: Product; photos: Photo[]; sections: string[] }) {
  const { pending, message, save } = useSave(businessId);
  const [value, setValue] = useState(initial), [price, setPrice] = useState((initial.priceCents / 100).toFixed(2));
  const [photoMessage, setPhotoMessage] = useState("");
  const [photoUploading, setPhotoUploading] = useState(false);
  const [previewUrl, setPreviewUrl] = useState("");
  const update = (patch: Partial<Product>) => setValue(v => ({ ...v, ...patch }));
  const uploadPhoto = async (file: File) => {
    setPhotoUploading(true);
    setPhotoMessage("");
    const localPreview = URL.createObjectURL(file);
    setPreviewUrl(localPreview);
    try {
      const form = new FormData();
      form.set("image", file);
      const response = await fetch(`/api/bakery/${businessId}/product-photo`, { method: "POST", body: form });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message ?? "Unable to upload the product image.");
      update({ photoRef: result.imageRef });
      setPhotoMessage("Product photo uploaded.");
    } catch (error) {
      setPreviewUrl("");
      setPhotoMessage(error instanceof Error ? error.message : "Unable to upload the product image.");
    } finally {
      setPhotoUploading(false);
    }
  };
  return <form onSubmit={async e => { e.preventDefault(); if (await save("product", { ...value, priceCents: Math.round(Number(price) * 100) }) && !initial.id) { setValue(emptyProduct); setPrice("5.00"); } }}>
    <fieldset disabled={pending}><legend>{initial.id ? `Edit ${initial.name}` : "Add a product"}</legend>
      <label>Section name<input name="sectionName" required maxLength={60} list="bakery-section-options" placeholder="e.g. Breakfast" value={value.sectionName} onChange={e => update({ sectionName: e.target.value })} /></label>
      <datalist id="bakery-section-options">{sections.map(section => <option key={section} value={section} />)}</datalist>
      <label>Product name<input name="name" required maxLength={120} value={value.name} onChange={e => update({ name: e.target.value })} /></label>
      <label>Description<textarea name="description" maxLength={2000} value={value.description} onChange={e => update({ description: e.target.value })} /></label>
      <div className="shop-grid"><label>Price (USD)<input name="price" type="number" min="0.01" max="10000" step="0.01" required value={price} onChange={e => setPrice(e.target.value)} /></label>
      <label>Units in stock<input name="stock" type="number" min={0} max={100000} required value={value.stock} onChange={e => update({ stock: Number(e.target.value) })} /></label>
      <label>Display order<input name="displayOrder" type="number" min={0} max={100000} required value={value.displayOrder} onChange={e => update({ displayOrder: Number(e.target.value) })} /></label></div>
      <fieldset className="product-photo-picker" disabled={photoUploading || pending}>
        <legend>Product photo</legend>
        <label>Upload a small product picture<input aria-label="Upload product picture" name="productPhoto" type="file" accept="image/jpeg,image/png,image/webp" onChange={e => { const file = e.currentTarget.files?.[0]; if (file) void uploadPhoto(file); e.currentTarget.value = ""; }} /></label>
        <p className="shop-note">Fixed card size: 160 × 160 px. JPEG, PNG, or WebP, up to 5 MB.</p>
        {(previewUrl || value.photoRef.startsWith(`bakery-products/${businessId}/`) || photos.find(p => p.ref === value.photoRef)) &&
          <img className="product-photo-preview" src={previewUrl || (value.photoRef.startsWith(`bakery-products/${businessId}/`) ? `/api/sites/${businessId}/products/image?photo=${encodeURIComponent(value.photoRef)}` : photos.find(p => p.ref === value.photoRef)?.url)} alt="Selected product photo" />}
        <p role="status">{photoUploading ? "Uploading photo…" : photoMessage}</p>
      </fieldset>
      <label>Or use a published website photo<select name="photoRef" value={value.photoRef.startsWith("bakery-products/") ? "" : value.photoRef} onChange={e => update({ photoRef: e.target.value })}><option value="">No published photo</option>{photos.map((photo, index) => <option key={`${photo.ref}-${index}`} value={photo.ref}>{photo.label}</option>)}</select></label>
      <label>Available on website<input name="active" type="checkbox" checked={value.active} onChange={e => update({ active: e.target.checked })} /></label>
      <button>{pending ? "Saving…" : "Save product"}</button>
    </fieldset><p role="status">{message}</p>
  </form>;
}
export function BakeryProducts({ businessId, products, photos }: { businessId: string; products: Product[]; photos: Photo[] }) {
  const sections = Array.from(new Set(products.map(product => product.sectionName).filter(Boolean))).sort((a, b) => a.localeCompare(b));
  return <><p className="shop-note">Saving changes updates the public catalog immediately. Photos must first be uploaded and published in Edit website.</p>
    {!photos.length && <p>No published photos yet. <a href={`/businesses/${businessId}/website`}>Open Edit website</a> to add them.</p>}
    <ProductForm businessId={businessId} initial={emptyProduct} photos={photos} sections={sections} />
    {!products.length && <p>No products yet. Add your first product above.</p>}
    {products.map(product => <details key={`${product.id}-${product.stock}-${product.priceCents}-${product.name}-${product.active}-${product.photoRef}-${product.displayOrder}-${product.sectionName}`}><summary>{product.sectionName} · {product.name} · {money(product.priceCents)} · {product.stock} in stock · {product.active ? "Active" : "Unavailable"}</summary><ProductForm businessId={businessId} initial={product} photos={photos} sections={sections} /></details>)}
  </>;
}
const defaultDelivery: BakeryDeliveryData = { preparationMinutes: 20, speedMph: 20, zones: [] };
export function BakeryDeliverySettings({ businessId, initial }: { businessId: string; initial: BakeryDeliveryData | null }) {
  const [value, setValue] = useState(initial ?? defaultDelivery), { pending, message, save } = useSave(businessId);
  const zone = (index: number, patch: Partial<BakeryDeliveryData["zones"][number]>) => setValue(v => ({ ...v, zones: v.zones.map((z, i) => i === index ? { ...z, ...patch } : z) }));
  return <form onSubmit={e => { e.preventDefault(); void save("delivery", value); }}><p className="shop-note">Demo estimates use each postal-code zone's approximate distance from your bakery, preparation time, and assumed speed. Addresses are not geocoded; traffic and road routing are not included. Arrival windows add a 15-minute buffer.</p>
    <fieldset disabled={pending}><legend>Delivery setup</legend><label>Preparation time (minutes)<input name="preparationMinutes" type="number" min={0} max={240} required value={value.preparationMinutes} onChange={e => setValue(v => ({ ...v, preparationMinutes: Number(e.target.value) }))} /></label>
    <label>Assumed delivery speed (miles/hour)<input name="speedMph" type="number" min={5} max={60} required value={value.speedMph} onChange={e => setValue(v => ({ ...v, speedMph: Number(e.target.value) }))} /></label>
    {value.zones.map((z, i) => <fieldset key={i}><legend>Zone {i + 1}</legend><label>Zone name<input required maxLength={100} value={z.label} onChange={e => zone(i, { label: e.target.value })} /></label>
      <label>ZIP codes (comma separated)<input required value={z.zipCodes.join(",")} onChange={e => zone(i, { zipCodes: e.target.value.split(",").map(s => s.trim()) })} /></label>
      <label>Approximate distance from bakery (miles)<input type="number" min={0} max={50} step="0.1" required value={z.miles} onChange={e => zone(i, { miles: Number(e.target.value) })} /></label>
      <label>Delivery fee (USD)<input type="number" min={0} max={100} step="0.01" required value={z.feeCents / 100} onChange={e => zone(i, { feeCents: Math.round(Number(e.target.value) * 100) })} /></label>
      <label>Zone active<input type="checkbox" checked={z.active} onChange={e => zone(i, { active: e.target.checked })} /></label><button type="button" onClick={() => setValue(v => ({ ...v, zones: v.zones.filter((_, index) => index !== i) }))}>Remove zone</button>
    </fieldset>)}
    <div className="shop-row"><button type="button" disabled={value.zones.length >= 30} onClick={() => setValue(v => ({ ...v, zones: [...v.zones, { label: "", zipCodes: [], miles: 0, feeCents: 0, active: true }] }))}>Add delivery zone</button><button>{pending ? "Saving…" : "Save delivery settings"}</button></div></fieldset><p role="status">{message}</p>
  </form>;
}
export function BakeryStatusButton({ businessId, orderId, version, status, fulfillment = "DELIVERY" }: { businessId: string; orderId: string; version: number; status: string; fulfillment?: "DELIVERY" | "PICKUP" }) {
  const { pending, message, save } = useSave(businessId);
  const next = status === "RECEIVED" ? "WORKING_ON_IT" : status === "WORKING_ON_IT" ? (fulfillment === "PICKUP" ? "READY_FOR_PICKUP" : "OUT_FOR_DELIVERY") : null;
  return <>{next && <button disabled={pending} onClick={() => void save("status", { orderId, version, status: next })}>{pending ? "Updating…" : `Mark ${orderLabels[next]}`}</button>}<p role="status">{message}</p></>;
}
