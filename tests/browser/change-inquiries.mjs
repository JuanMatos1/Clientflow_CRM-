// Run only against an isolated app with PGLITE_DATA_DIR=memory:// on port 3100.
// Synthetic accounts and notifications must never enter the ordinary workspace.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
const base = process.env.API_BASE_URL ?? "http://localhost:3100";
if (process.env.INQUIRY_TEST_DISPOSABLE !== "true" || new URL(base).port === "3000") {
  throw new Error("Use a disposable PGlite app on port 3100 and set INQUIRY_TEST_DISPOSABLE=true. The normal workspace is not a browser-test database.");
}
const browser = process.env.COLOR_BROWSER_URL ?? "http://localhost:9391";
const output = new URL("../../artifacts/change-inquiries/", import.meta.url);
const pages = await (await fetch(`${browser}/json/list`)).json();
const target = pages.find(page => page.type === "page" && (page.url === "about:blank" || page.url.startsWith(base)))
  ?? await (await fetch(`${browser}/json/new?about:blank`, { method: "PUT" })).json();
assert.ok(target, "Open an isolated browser with an about:blank tab.");
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
const pending = new Map(); let sequence = 0;
socket.onmessage = event => {
  const message = JSON.parse(event.data), operation = pending.get(message.id);
  if (operation) { pending.delete(message.id); message.error ? operation.reject(new Error(message.error.message)) : operation.resolve(message.result); }
};
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++sequence;
    const timeout = setTimeout(() => { pending.delete(id); reject(new Error(`Timed out: ${method}`)); }, 60_000);
    pending.set(id, { resolve: value => { clearTimeout(timeout); resolve(value); }, reject: error => { clearTimeout(timeout); reject(error); } });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const result = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true });
  assert.ok(!result.exceptionDetails, JSON.stringify(result.exceptionDetails)); return result.result.value;
}
async function until(expression, timeout = 60_000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (await evaluate(expression)) return;
    await new Promise(resolve => setTimeout(resolve, 150));
  }
  throw new Error(`Timed out: ${expression}\n${await evaluate("document.body.innerText.slice(0, 1600)")}`);
}
async function navigate(path) {
  await send("Page.navigate", { url: `${base}${path}` });
  await until(`location.pathname===${JSON.stringify(path.split("?")[0])} && document.readyState==='complete' && !!document.querySelector('main')`);
}
async function keyboard(key, code = key, vk = key === "Tab" ? 9 : 13) {
  await send("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: vk,
    ...(key === "Enter" ? { text: "\r", unmodifiedText: "\r" } : {}) });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: vk });
}
async function setCookie(cookie) {
  await send("Network.clearBrowserCookies");
  const pair = cookie.split(";")[0], split = pair.indexOf("=");
  await send("Network.setCookie", { name: pair.slice(0, split), value: pair.slice(split + 1), url: base, httpOnly: true });
}
async function login(email, password, accountType) {
  const response = await fetch(`${base}/api/auth/login`, { method: "POST", headers: { origin: base, "content-type": "application/json" }, body: JSON.stringify({ email, password, accountType }) });
  assert.equal(response.status, 200, `Login failed: ${response.status}`);
  return response.headers.get("set-cookie");
}
async function screenshot(name) {
  await until(`document.readyState==='complete' && !document.querySelector('.cf-page-loading,.cf-navigation-loading') && !!document.querySelector('main h1') && !document.querySelector('main h1').textContent.startsWith('Loading') && document.querySelector('main h1').getBoundingClientRect().height>0`);
  await evaluate(`window.scrollTo(0,0)`);
  await evaluate(`new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))`);
  await mkdir(output, { recursive: true });
  const result = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
  await writeFile(new URL(name, output), Buffer.from(result.data, "base64"));
}
async function pressButton(text) {
  const selector = `Array.from(document.querySelectorAll('main button')).find(button=>button.textContent.trim()===${JSON.stringify(text)} && !button.matches(':disabled'))`;
  await until(`!!(${selector})`);
  await evaluate(`(${selector}).focus()`); await keyboard("Enter");
}
const stamp = Date.now(), email = `browser-inquiry-${stamp}@example.test`, password = "Inquiry-browser-test-2026!";
const title = `Browser change inquiry ${stamp}`;
if (process.argv.includes("--capture-current")) {
  try {
    await send("Page.enable"); await send("Runtime.enable");
    await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
    await screenshot("support-thread-desktop.png");
    await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await screenshot("support-thread-mobile.png");
    console.log("PASS captured current isolated conversation at desktop and mobile widths");
  } finally { socket.close(); }
  process.exit(0);
}
if (process.argv.includes("--account-bar-only")) {
  try {
    await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable");
    await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
    await setCookie(await login("developer@clientflow.test", "Clientflow-test-2026!", "developer"));
    await navigate("/");
    await until(`!!document.querySelector('.workspace-account button') && document.body.innerText.includes('Developer overview')`);
    assert.equal(await evaluate(`getComputedStyle(document.querySelector('.workspace-account')).position`), "static");
    assert.ok(await evaluate(`(() => { const button=document.querySelector('.workspace-account button'), box=button.getBoundingClientRect(); return button.contains(document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)); })()`), "Developer account actions must not be covered by the dashboard");
    await screenshot("developer-static-account-bar.png");
    await evaluate(`document.querySelector('.workspace-account button').click()`);
    await until(`location.pathname==='/login'`);
    console.log("PASS developer account bar stays in page flow, remains visible, and supports sign-out");
  } finally { socket.close(); }
  process.exit(0);
}
try {
  await send("Page.enable"); await send("Runtime.enable"); await send("Network.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  const developerCookie = await login("developer@clientflow.test", "Clientflow-test-2026!", "developer");
  await send("Network.clearBrowserCookies");
  await navigate("/signup?option=standard");
  await until(`!!document.querySelector('input[name="first_name"]')`);
  await until(`Object.keys(document.querySelector('form')).some(key=>key.startsWith('__reactProps'))`);
  const values = { first_name: "Browser", last_name: "Owner", owner_email: email, password, password_confirmation: password,
    billing_street: "10 Test Street", billing_city: "Test City", billing_state: "NY", billing_zip: "10001",
    name: `Browser Inquiry Studio ${stamp}`, description: "Synthetic inquiry browser verification", email: "studio@example.test", phone_number: "2125550100" };
  for (const [name, value] of Object.entries(values)) {
    await evaluate(`document.querySelector('form [name=${JSON.stringify(name)}]').focus()`);
    await send("Input.insertText", { text: value });
  }
  await evaluate(`document.querySelector('button[type="submit"]').focus()`); await keyboard("Enter");
  await until(`location.pathname==='/subscription' && document.querySelector('main h1')?.textContent==='Standard website'`);
  const businessId = await evaluate(`new URL(location.href).searchParams.get('businessId')`);
  assert.ok(businessId);
  console.log("PASS fresh owner signup reaches checkout without payment");
  await until(`Array.from(document.querySelectorAll('a')).some(a=>a.textContent.trim()==='Back to owner dashboard')`);
  await evaluate(`Array.from(document.querySelectorAll('a')).find(a=>a.textContent==='Back to owner dashboard').click()`);
  await until(`location.pathname==='/owner' && !!document.querySelector('.owner-workspace')`);
  assert.equal(await evaluate(`!!document.querySelector('button[aria-label="Message developer"]')`), false, "Messaging must be unavailable before checkout");
  await navigate(`/subscription?businessId=${businessId}`);
  await pressButton("Continue demo checkout"); await pressButton("Confirm demo action");
  await until(`document.body.innerText.includes('Status: ACTIVE') && document.body.innerText.includes('Demo paid')`);
  await navigate(`/owner?businessId=${businessId}`);
  await until(`!!document.querySelector('button[aria-label="Message developer"]')`);
  await evaluate(`document.querySelector('button[aria-label="Message developer"]').focus()`); await keyboard("Enter");
  await until(`!!document.querySelector('dialog[open] input[name="subject"]')`);
  assert.equal(await evaluate(`document.querySelectorAll('dialog[open] input,dialog[open] textarea').length`), 2);
  assert.equal(await evaluate(`document.activeElement.name`), "subject");
  await send("Input.insertText", { text: title }); await keyboard("Tab");
  assert.equal(await evaluate("document.activeElement.tagName"), "TEXTAREA");
  await send("Input.insertText", { text: "Please update our weekday opening hours to 9 am–5 pm." }); await keyboard("Tab");
  assert.equal(await evaluate("document.activeElement.tagName"), "BUTTON");
  await screenshot("message-developer-dialog-desktop.png");
  await keyboard("Escape", "Escape", 27);
  await until(`!document.querySelector('dialog[open]')`);
  assert.equal(await evaluate(`document.activeElement.getAttribute('aria-label')`), "Message developer");
  await keyboard("Enter"); await until(`!!document.querySelector('dialog[open]')`);
  assert.equal(await evaluate(`document.querySelector('dialog[open] input[name="subject"]').value`), title);
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await screenshot("message-developer-dialog-mobile.png");
  assert.equal(await evaluate("document.documentElement.scrollWidth <= innerWidth"), true, "Composer mobile horizontal overflow");
  await evaluate(`document.querySelector('dialog[open] button:not([type="button"])').focus()`); await keyboard("Enter");
  await until(`location.pathname.startsWith('/change-requests/') && document.body.innerText.includes('Your request is ready for review')`);
  const threadPath = await evaluate("location.pathname");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await screenshot("owner-inquiry-desktop.png");
  console.log("PASS messaging requires checkout; Subject/Message icon dialog supports keyboard, Escape, draft retention, and mobile layout");
  await setCookie(developerCookie); await navigate("/notifications");
  await until(`document.body.innerText.includes(${JSON.stringify(title)})`);
  await evaluate(`document.querySelector('a[href=${JSON.stringify(threadPath)}]').click()`);
  await until(`location.pathname===${JSON.stringify(threadPath)} && !!document.getElementById('reply-body')`);
  await evaluate(`document.getElementById('reply-body').focus()`);
  await send("Input.insertText", { text: "I can update the opening hours. Is Saturday staying the same?" }); await keyboard("Tab"); await keyboard("Enter");
  await until(`document.querySelector('ol').innerText.includes('Is Saturday staying the same?')`);
  console.log("PASS developer notification opens exact conversation and keyboard reply persists");
  const ownerCookie = await login(email, password, "owner"); await setCookie(ownerCookie);
  await navigate("/notifications"); await until(`document.body.innerText.includes('Your developer replied')`);
  await evaluate(`document.querySelector('a[href=${JSON.stringify(threadPath)}]').click()`);
  await until(`location.pathname===${JSON.stringify(threadPath)} && !!document.getElementById('reply-body')`);
  await evaluate(`document.getElementById('reply-body').focus()`);
  await send("Input.insertText", { text: "Yes, please leave Saturday unchanged." }); await keyboard("Tab"); await keyboard("Enter");
  await until(`document.querySelector('ol').innerText.includes('Saturday unchanged.')`);
  await send("Page.reload"); await until(`document.querySelector('ol')?.innerText.includes('Saturday unchanged.')`);
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  assert.equal(await evaluate("document.documentElement.scrollWidth <= innerWidth"), true, "Mobile horizontal overflow");
  await screenshot("owner-conversation-mobile.png");
  console.log("PASS owner reply notification, follow-up, reload persistence, and 390px layout");
  await setCookie(developerCookie); await navigate("/notifications");
  await until(`document.body.innerText.includes('Owner replied to an inquiry')`);
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await screenshot("developer-notifications-desktop.png");
  // Test automatic refresh and unsent-draft preservation in the active developer thread.
  await navigate(threadPath);
  await evaluate(`document.getElementById('reply-body').focus()`);
  await send("Input.insertText", { text: "Unsent developer draft" });
  const ownerToken = ownerCookie.split(";")[0];
  const followup = await fetch(`${base}/api/change-requests/reply`, { method: "POST", headers: { origin: base, cookie: ownerToken, "content-type": "application/json" },
    body: JSON.stringify({ inquiryId: threadPath.split("/").at(-1), body: "One more detail for the automatic refresh check.", submissionKey: crypto.randomUUID() }) });
  assert.equal(followup.status, 200);
  await until(`document.querySelector('ol').innerText.includes('automatic refresh check.')`, 40_000);
  assert.equal(await evaluate("document.getElementById('reply-body').value"), "Unsent developer draft");
  console.log("PASS automatic conversation refresh preserves an unsent reply draft");
  await send("Network.setBlockedURLs", { urls: [`${base}/api/change-requests/*`] });
  await evaluate(`window.dispatchEvent(new Event('focus'))`);
  await until(`!!document.querySelector('[role="alert"]')`);
  assert.equal(await evaluate("document.getElementById('reply-body').value"), "Unsent developer draft");
  assert.ok(await evaluate(`document.querySelector('ol').innerText.includes('automatic refresh check.')`));
  await send("Network.setBlockedURLs", { urls: [] });
  await evaluate(`Array.from(document.querySelectorAll('button')).find(button=>button.textContent==='Retry refresh').click()`);
  await until(`!document.querySelector('[role="alert"]')`);
  console.log("PASS failed refresh retains saved messages and draft, then recovers on retry");

  await setCookie(ownerCookie); await navigate(`/subscription?businessId=${businessId}`);
  await pressButton("Cancel demo renewal"); await pressButton("Confirm demo action");
  await until(`document.body.innerText.includes('· Cancellation scheduled')`);
  await pressButton("Resume demo renewal"); await pressButton("Confirm demo action");
  await until(`!document.body.innerText.includes('· Cancellation scheduled') && document.body.innerText.includes('Review demo renewal')`);
  await evaluate(`document.querySelector('main details summary').focus()`); await keyboard("Enter");
  await until(`document.querySelector('main details').open`);
  await pressButton("Simulate failed payment");
  await until(`document.body.innerText.includes('Status: PAST_DUE')`);
  await pressButton("Retry demo payment"); await pressButton("Confirm demo action");
  await until(`document.body.innerText.includes('Status: ACTIVE') && document.querySelector('#billing-history-heading').parentElement.querySelectorAll('li').length===3`);
  await evaluate(`document.querySelector('input[name="demo-plan"][value="CRM"]').click()`);
  await pressButton("Review plan change"); await pressButton("Confirm demo action");
  await until(`Array.from(document.querySelectorAll('main section>p')).some(p=>p.textContent.includes('$79/month USD')) && document.querySelector('#billing-history-heading').parentElement.querySelectorAll('li').length===4`);
  await screenshot("subscription-billing-desktop.png");
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  assert.equal(await evaluate("document.documentElement.scrollWidth <= innerWidth"), true, "Billing mobile horizontal overflow");
  await screenshot("subscription-billing-mobile.png");
  console.log("PASS checkout, scheduled cancellation, resumption, payment failure/recovery, plan change, and billing history");
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await pressButton("Simulate failed payment"); await until(`document.body.innerText.includes('Status: PAST_DUE')`);
  await pressButton("Cancel subscription"); await pressButton("Confirm demo action");
  await until(`document.body.innerText.includes('Status: CANCELED')`);
  await navigate(`/owner?businessId=${businessId}`);
  await until(`!!document.querySelector('button[aria-label="Send support inquiry"]') && !!document.querySelector('.od-support')`);
  assert.equal(await evaluate(`document.body.innerText.includes('Demo subscription')`), false);
  assert.equal(await evaluate(`document.querySelector('.workspace-account').innerText.includes('subscription')`), false);
  assert.equal(await evaluate(`getComputedStyle(document.querySelector('.workspace-account')).position`), "static");
  await evaluate(`window.scrollTo(0,0)`);
  const barTop = await evaluate(`document.querySelector('.workspace-account').getBoundingClientRect().top`);
  await evaluate(`window.scrollTo(0,300); new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))`);
  assert.ok(await evaluate(`document.querySelector('.workspace-account').getBoundingClientRect().top < ${barTop} - 20`), "Account bar should scroll out with the page");
  await screenshot("owner-support-canceled-desktop.png");
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  assert.equal(await evaluate("document.documentElement.scrollWidth <= innerWidth"), true, "Support dashboard mobile overflow");
  await screenshot("owner-support-canceled-mobile.png");
  await evaluate(`document.querySelector('button[aria-label="Send support inquiry"]').click()`);
  await until(`!!document.querySelector('dialog[open] input[name="subject"]')`);
  await send("Input.insertText", { text: "Support after cancellation" }); await keyboard("Tab");
  await send("Input.insertText", { text: "Please help me review my service options." }); await keyboard("Tab"); await keyboard("Enter");
  await until(`location.pathname.startsWith('/change-requests/') && document.body.innerText.includes('Support after cancellation')`);
  console.log("PASS actual plan names, static account bar, visible support section, and new inquiries after cancellation");
  console.log(`PASS browser drill completed; synthetic owner ${email}; business ${businessId}`);
} catch (error) {
  console.error(await evaluate(`JSON.stringify({active:document.activeElement?.tagName,fields:[...document.querySelectorAll('form input, form textarea')].map(e=>({name:e.name,valid:e.validity.valid,empty:!e.value}))})`));
  throw error;
} finally { socket.close(); }
