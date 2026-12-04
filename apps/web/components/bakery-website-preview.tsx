"use client";

import { useState, type FormEvent } from "react";
import { money, shopFetch, type ShopCatalog, type ShopQuote } from "./bakery-shared";
import "./bakery.css";

type Fulfillment = "DELIVERY" | "PICKUP";
type PreviewOrder = {
  orderNumber: string;
  fulfillment: Fulfillment;
  customerName: string;
  items: { name: string; quantity: number; priceCents: number }[];
  subtotalCents: number;
  deliveryFeeCents: number;
  arrivalFrom: number | null;
  arrivalTo: number | null;
};

const nextStatus = (status: number, fulfillment: Fulfillment) =>
  status >= 1 ? fulfillment === "PICKUP" ? "Ready for pickup" : "On the way" : "Working on it";

export function BakeryWebsitePreview({ businessId, catalog }: { businessId: string; catalog: ShopCatalog }) {
  const sections = Array.from(new Set(catalog.products.map(product => product.sectionName)));
  const [cart, setCart] = useState<Record<string, number>>({});
  const [fulfillment, setFulfillment] = useState<Fulfillment>(catalog.deliveryAvailable ? "DELIVERY" : "PICKUP");
  const [order, setOrder] = useState<PreviewOrder | null>(null);
  const [status, setStatus] = useState(0);
  const [zip, setZip] = useState("");
  const [quote, setQuote] = useState<(ShopQuote & { zip: string }) | null>(null);
  const [quoteMessage, setQuoteMessage] = useState("");
  const [quoteBusy, setQuoteBusy] = useState(false);
  const items = Object.entries(cart)
    .map(([id, quantity]) => ({ product: catalog.products.find(product => product.id === id), id, quantity }))
    .filter((item): item is typeof item & { product: NonNullable<typeof item.product> } => Boolean(item.product));
  const subtotalCents = items.reduce((total, item) => total + item.product.priceCents * item.quantity, 0);
  const productCount = items.reduce((total, item) => total + item.quantity, 0);
  const deliveryFeeCents = fulfillment === "PICKUP" ? 0 : quote?.zip === zip ? quote.feeCents : null;

  function addProduct(productId: string) {
    const product = catalog.products.find(item => item.id === productId);
    if (!product || product.stock <= 0) return;
    setCart(current => ({
      ...current,
      [productId]: Math.min(product.stock, (current[productId] ?? 0) + 1),
    }));
  }

  function updateQuantity(productId: string, quantity: number) {
    setCart(current => {
      const updated = { ...current };
      if (quantity <= 0) delete updated[productId];
      else updated[productId] = quantity;
      return updated;
    });
  }

  async function getDeliveryEstimate() {
    if (!/^\d{5}$/.test(zip)) {
      setQuoteMessage("Enter a valid five-digit ZIP code to check delivery.");
      setQuote(null);
      return;
    }
    setQuoteBusy(true);
    setQuoteMessage("");
    try {
      const estimate = await shopFetch(`/api/sites/${encodeURIComponent(businessId)}/shop?zip=${encodeURIComponent(zip)}`) as ShopQuote;
      setQuote({ ...estimate, zip });
    } catch (error) {
      setQuote(null);
      setQuoteMessage(error instanceof Error ? error.message : "Unable to estimate delivery. Try again.");
    } finally {
      setQuoteBusy(false);
    }
  }

  function checkout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (fulfillment === "DELIVERY" && deliveryFeeCents === null) {
      setQuoteMessage("Get a delivery estimate for this ZIP code before placing the demo order.");
      return;
    }
    const form = new FormData(event.currentTarget);
    const customerName = String(form.get("name") ?? "").trim();
    const receiptItems = items.map(({ product, quantity }) => ({
      name: product.name,
      quantity,
      priceCents: product.priceCents,
    }));
    setOrder({
      orderNumber: `BK-DEMO-${crypto.randomUUID().slice(0, 6).toUpperCase()}`,
      fulfillment,
      customerName,
      items: receiptItems,
      subtotalCents,
      deliveryFeeCents: deliveryFeeCents ?? 0,
      arrivalFrom: fulfillment === "DELIVERY" && quote?.zip === zip ? quote.minutesFrom : null,
      arrivalTo: fulfillment === "DELIVERY" && quote?.zip === zip ? quote.minutesTo : null,
    });
    setStatus(0);
    setCart({});
  }

  function startAnotherOrder() {
    setOrder(null);
    setStatus(0);
  }

  return <section id="preview-products" className="bakery-panel bakery-shop-page" aria-label="Bakery products and ordering preview">
    <header className="shop-storefront-header">
      <div><p className="shop-eyebrow">Fresh from the bakery</p><h1>{catalog.name}</h1></div>
      <a className="shop-preview-cart-link" href="#preview-cart" aria-label={`View shopping cart, ${productCount} items`}>
        Shopping cart <span>{productCount}</span>
      </a>
    </header>
    <p className="shop-demo-note"><strong>Interactive preview</strong><span>Try the customer flow. Demo orders are not saved, and no payment is taken.</span></p>

    {catalog.products.length ? sections.map(section => <section key={section} aria-label={section}>
      <h2 className="shop-section-heading">{section}</h2>
      <div className="shop-grid shop-product-grid">{catalog.products.filter(product => product.sectionName === section).map(product => {
        const quantity = cart[product.id] ?? 0;
        const soldOut = product.stock <= 0;
        return <article className="shop-card shop-product-card" key={product.id}>
          {product.imageUrl ? <img src={product.imageUrl} alt={product.name} /> : <div className="shop-preview" aria-label="No product photo">Photo coming soon</div>}
          <div className="shop-product-copy"><h2>{product.name}</h2><p>{product.description}</p></div>
          <div className="shop-product-footer"><div><strong>{money(product.priceCents)}</strong><span>{soldOut ? "Sold out" : `${product.stock - quantity} available`}</span></div>
            {quantity > 0
              ? <div className="shop-preview-quantity" aria-label={`${quantity} ${product.name} in cart`}>
                  <button type="button" aria-label={`Remove one ${product.name}`} onClick={() => updateQuantity(product.id, quantity - 1)}>−</button>
                  <span>{quantity}</span>
                  <button type="button" aria-label={`Add one ${product.name}`} disabled={quantity >= product.stock} onClick={() => addProduct(product.id)}>+</button>
                </div>
              : <button type="button" disabled={soldOut} aria-label={`Add ${product.name} to cart`} onClick={() => addProduct(product.id)}><span aria-hidden="true">+</span><span>Add</span></button>}
          </div>
        </article>;
      })}</div>
    </section>) : <section className="shop-empty" aria-label="Catalog empty"><div className="shop-empty-mark" aria-hidden="true">G</div><p className="shop-eyebrow">Menu coming soon</p><h2>Products will appear here</h2><p>Add products in your bakery dashboard to preview them here.</p></section>}

    <section id="preview-cart" className="shop-cart" aria-labelledby="preview-cart-heading">
      <p className="shop-eyebrow">Customer checkout</p>
      <h2 id="preview-cart-heading">Shopping cart</h2>
      {!order && !items.length ? <div className="shop-cart-empty"><span aria-hidden="true">0</span><p>Your cart is empty.</p><small>Add a product above to try checkout.</small></div> : null}
      {!order && items.length > 0 && <>
        <div className="shop-preview-cart-items">{items.map(({ product, id, quantity }) => <article className="shop-card shop-preview-cart-item" key={id}>
          <div><h3>{product.name}</h3><span>{money(product.priceCents)} each</span></div>
          <div className="shop-preview-quantity" aria-label={`Quantity for ${product.name}`}>
            <button type="button" aria-label={`Remove one ${product.name}`} onClick={() => updateQuantity(id, quantity - 1)}>−</button>
            <span>{quantity}</span>
            <button type="button" aria-label={`Add one ${product.name}`} disabled={quantity >= product.stock} onClick={() => addProduct(id)}>+</button>
          </div>
          <strong>{money(product.priceCents * quantity)}</strong>
          <button type="button" className="shop-preview-remove" onClick={() => updateQuantity(id, 0)}>Remove</button>
        </article>)}</div>
        <div className="shop-preview-summary">
          <p>Product subtotal <strong>{money(subtotalCents)}</strong></p>
          <p>Delivery <strong>{deliveryFeeCents === null ? "Estimate required" : money(deliveryFeeCents)}</strong></p>
          <p className="shop-preview-total">Total <strong>{deliveryFeeCents === null ? "—" : money(subtotalCents + deliveryFeeCents)}</strong></p>
        </div>
        <form className="shop-preview-checkout" onSubmit={checkout}>
          <fieldset className="shop-preview-fulfillment">
            <legend>How would you like to receive your order?</legend>
            <label className={fulfillment === "DELIVERY" ? "is-selected" : ""}>
              <input type="radio" name="fulfillment" value="DELIVERY" checked={fulfillment === "DELIVERY"} disabled={!catalog.deliveryAvailable} onChange={() => { setFulfillment("DELIVERY"); setQuoteMessage(""); }} />
              <span><strong>Delivery</strong><small>{catalog.deliveryAvailable ? "Check availability and fee using your ZIP code." : "Delivery is not set up for this bakery."}</small></span>
            </label>
            <label className={fulfillment === "PICKUP" ? "is-selected" : ""}>
              <input type="radio" name="fulfillment" value="PICKUP" checked={fulfillment === "PICKUP"} onChange={() => { setFulfillment("PICKUP"); setQuoteMessage(""); }} />
              <span><strong>Pickup</strong><small>{catalog.publicAddress ? `Collect your order at ${catalog.publicAddress}.` : "Collect your order from the bakery."}{catalog.openingHours ? ` Hours: ${catalog.openingHours}.` : ""}</small></span>
            </label>
          </fieldset>
          <fieldset className="shop-preview-contact">
            <legend>Your contact details</legend>
            <label>Full name<input name="name" autoComplete="name" required maxLength={120} placeholder="Your full name" /></label>
            <label>Email<input name="email" type="email" autoComplete="email" required maxLength={254} placeholder="name@example.com" /></label>
            <label>Phone<input name="phone" type="tel" autoComplete="tel" required minLength={7} maxLength={30} placeholder="(555) 010-1234" /></label>
          </fieldset>
          {fulfillment === "DELIVERY" && catalog.deliveryAvailable && <>
            <fieldset className="shop-preview-contact">
              <legend>Delivery address</legend>
              <label>Street address<input name="street" autoComplete="street-address" required maxLength={250} placeholder="Street address" /></label>
              <label>City<input name="city" autoComplete="address-level2" required maxLength={100} placeholder="City" /></label>
              <label>State<input name="state" autoComplete="address-level1" required pattern="[A-Za-z]{2}" title="Enter the two-letter state code." maxLength={2} placeholder="NY" /></label>
              <label>Delivery ZIP code<input name="zip" autoComplete="postal-code" required inputMode="numeric" pattern="[0-9]{5}" title="Enter a five-digit ZIP code." maxLength={5} placeholder="10001" value={zip} onChange={event => { setZip(event.target.value); setQuoteMessage(""); }} /></label>
            </fieldset>
            <button type="button" className="shop-preview-estimate" disabled={quoteBusy || !/^\d{5}$/.test(zip)} onClick={getDeliveryEstimate}>{quoteBusy ? "Checking delivery…" : "Get delivery estimate"}</button>
            {quote?.zip === zip && <p className="shop-preview-quote" role="status">{quote.label} · {quote.miles} miles · {money(quote.feeCents)} · {quote.minutesFrom}–{quote.minutesTo} minutes</p>}
          </>}
          {quoteMessage && <p className="shop-error" role="alert">{quoteMessage}</p>}
          <p className="shop-preview-payment-note">Demo checkout only. No card details are collected and no payment or real order is created.</p>
          <button className="shop-preview-place-order" type="submit" disabled={quoteBusy || deliveryFeeCents === null}>Place demo order · {deliveryFeeCents === null ? "quote required" : money(subtotalCents + deliveryFeeCents)}</button>
        </form>
      </>}
      {order && <section className="shop-preview-receipt" aria-labelledby="preview-receipt-heading" aria-live="polite">
        <p className="shop-eyebrow">Order confirmed · demo only</p>
        <h3 id="preview-receipt-heading">Thank you, {order.customerName}!</h3>
        <p>Your example {order.fulfillment === "PICKUP" ? "pickup" : "delivery"} order is ready to track.</p>
        <span className="shop-eyebrow">Your example order number</span>
        <strong className="shop-preview-order-number">{order.orderNumber}</strong>
        <div className="shop-preview-summary">{order.items.map(item => <p key={item.name}>{item.name} × {item.quantity}<strong>{money(item.priceCents * item.quantity)}</strong></p>)}<p className="shop-preview-total">Subtotal<strong>{money(order.subtotalCents)}</strong></p></div>
        <div className="shop-preview-summary">
          <p>{order.fulfillment === "PICKUP" ? "Pickup" : "Delivery"}<strong>{money(order.deliveryFeeCents)}</strong></p>
          <p className="shop-preview-total">Total<strong>{money(order.subtotalCents + order.deliveryFeeCents)}</strong></p>
        </div>
        {order.arrivalFrom !== null && order.arrivalTo !== null && <p className="shop-preview-quote">Estimated arrival: {order.arrivalFrom}–{order.arrivalTo} minutes</p>}
        <ol className="shop-timeline">
          <li aria-current={status === 0 ? "step" : undefined}>Pending</li>
          <li aria-current={status === 1 ? "step" : undefined}>Working on it</li>
          <li aria-current={status === 2 ? "step" : undefined}>{order.fulfillment === "PICKUP" ? "Ready for pickup" : "On the way"}</li>
        </ol>
        {status < 2
          ? <button type="button" onClick={() => setStatus(current => Math.min(2, current + 1))}>Simulate owner status update · {nextStatus(status, order.fulfillment)}</button>
          : <p className="shop-note">This is a private preview only. No real order was sent to the bakery.</p>}
        <button type="button" className="shop-preview-another-order" onClick={startAnotherOrder}>Start another demo order</button>
      </section>}
    </section>
  </section>;
}
