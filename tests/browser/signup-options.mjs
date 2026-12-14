// Run only against a disposable in-memory app on port 3100 and a CDP browser on 9392.
import assert from "node:assert/strict";
const base = process.env.API_BASE_URL ?? "http://localhost:3100";
if (process.env.INQUIRY_TEST_DISPOSABLE !== "true" || new URL(base).port !== "3100") throw Error("Use the disposable app on port 3100.");
const target = await (await fetch("http://localhost:9392/json/new?about:blank", { method: "PUT" })).json();
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
let sequence = 0;
const pending = new Map();
socket.onmessage = event => {
  const message = JSON.parse(event.data), operation = pending.get(message.id);
  if (!operation) return;
  pending.delete(message.id);
  message.error ? operation.reject(Error(message.error.message)) : operation.resolve(message.result);
};
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++sequence;
    const timer = setTimeout(() => { pending.delete(id); reject(Error(`CDP timeout: ${method}`)); }, 60000);
    pending.set(id, { resolve: value => { clearTimeout(timer); resolve(value); }, reject: error => { clearTimeout(timer); reject(error); } });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  assert.ok(!result.exceptionDetails, JSON.stringify(result.exceptionDetails));
  return result.result.value;
}
async function until(expression) {
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    if (await evaluate(expression)) return;
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  throw Error(`Timed out: ${expression}\n${await evaluate("document.body.innerText.slice(0,1800)")}`);
}
async function navigate(path) {
  await send("Page.navigate", { url: base + path });
  await until(`location.pathname === ${JSON.stringify(path.split("?")[0])} && document.readyState === 'complete' && !!document.querySelector('main')`);
  await until("Array.from(document.querySelectorAll('input,button')).some(e=>Object.keys(e).some(k=>k.startsWith('__reactProps'))) ");
}
async function key(key, code, virtualKey) {
  await send("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: virtualKey });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: virtualKey });
}
async function fill(values) {
  for (const [name, value] of Object.entries(values)) {
    await evaluate(`(()=>{const e=document.querySelector('form [name="${name}"]'); const prototype=e.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(prototype,'value').set.call(e,${JSON.stringify(value)});e.dispatchEvent(new Event('input',{bubbles:true}));})()`);
  }
}
try {
  await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable");
  await send("Network.clearBrowserCookies");
  await navigate("/login");
  assert.equal(await evaluate("document.querySelector('a[href=\"/signup\"]').textContent"), "Sign up");
  await navigate("/signup");
  // Reach the standard option with Tab, then select with Space.
  for (let i = 0; i < 15; i++) {
    await key("Tab", "Tab", 9);
    if (await evaluate("document.activeElement?.name==='signup_choice'")) break;
  }
  assert.equal(await evaluate("document.activeElement?.value"), "standard");
  await key(" ", "Space", 32);
  await until("!!document.querySelector('[name=password]')");
  assert.equal(await evaluate("document.querySelectorAll('[name=website_plan]').length"), 3);
  for (const text of ["$39/month", "$79/month", "$149/month", "Bakery", "Barbershop", "Salon", "Contact"]) {
    assert.equal(await evaluate(`document.body.innerText.includes(${JSON.stringify(text)})`), true);
  }
  await key("ArrowRight", "ArrowRight", 39);
  await until("!!document.querySelector('[name=callbackDate]') && !document.querySelector('[name=password]')");
  await key("ArrowLeft", "ArrowLeft", 37);
  await until("!!document.querySelector('[name=password]')");
  for (const width of [390, 1280]) {
    await send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: false });
    assert.equal(await evaluate("document.documentElement.scrollWidth <= innerWidth"), true);
  }
  const suffix = Date.now();
  await fill({ first_name: "Fictional", last_name: "Owner", owner_email: `browser-${suffix}@example.test`, password: "fictional signup passphrase", password_confirmation: "fictional signup passphrase", billing_street: "1 Example St", billing_city: "Example", billing_state: "NY", billing_zip: "10001", name: "Browser Signup Studio", description: "A fictional website for signup verification", email: `hello-${suffix}@example.test`, phone_number: "2125550100" });
  await evaluate("document.querySelector('[name=website_plan][value=PLUS]').click();document.querySelector('form button[type=submit]').click()");
  await until("location.pathname==='/subscription' && document.body.innerText.includes('Browser Signup Studio')");
  await until("Array.from(document.querySelectorAll('button')).some(b=>b.textContent==='Continue demo checkout' && Object.keys(b).some(k=>k.startsWith('__reactProps')))");
  await evaluate("Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Continue demo checkout').click()");
  await until("Array.from(document.querySelectorAll('button')).some(b=>b.textContent==='Confirm demo action')");
  await evaluate("Array.from(document.querySelectorAll('button')).find(b=>b.textContent==='Confirm demo action').click()");
  await until("document.body.innerText.includes('Demo paid')");
  await evaluate("Array.from(document.querySelectorAll('a')).find(a=>a.textContent==='Open owner dashboard').click()");
  await until("location.pathname==='/owner' && document.body.innerText.includes('Browser Signup Studio')");
  console.log("PASS keyboard signup choices, four templates, three plans, narrow layout, simulated checkout and owner dashboard");
  await send("Network.clearBrowserCookies");
  await navigate("/signup?option=tailored");
  await fill({ name: "Fictional Contact", phone: "2125550199", email: `tailored-${suffix}@example.test`, description: "We need a tailored website with a custom inventory workflow.", callbackDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0,10), callbackTime: "14:30", callbackTimeZone: "America/New_York" });
  await evaluate("document.querySelector('form button[type=submit]').click()");
  await until("!!document.querySelector('[role=status]')");
  assert.equal(await evaluate("document.querySelector('[role=status]').textContent.includes('not a confirmed appointment')"), true);
  console.log("PASS tailored consultation submission and callback confirmation");
} finally { socket.close(); }
