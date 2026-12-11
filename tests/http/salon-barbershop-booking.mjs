// Run only against the separate local preview with its own disposable database.
import assert from "node:assert/strict";
const base = process.env.API_BASE_URL ?? "http://localhost:3100";
if (process.env.INQUIRY_TEST_DISPOSABLE !== "true" || new URL(base).hostname !== "localhost" || new URL(base).port !== "3100") throw Error("Use a disposable local preview on localhost:3100.");
process.env.API_BASE_URL = base;
process.env.DEVELOPER_EMAIL ??= "developer@clientflow.test";
process.env.DEVELOPER_PASSWORD ??= "Clientflow-test-2026!";
const { ownerFixture } = await import("./provisioned-session.mjs");
const date = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
const dayOfWeek = new Date(`${date}T00:00:00Z`).getUTCDay();
const decode = text => text.replaceAll("&amp;", "&").replaceAll("&quot;", '"').replaceAll("&#x27;", "'");
async function request(path, { cookie, body, json } = {}) {
  return fetch(base + path, { redirect: "manual", signal: AbortSignal.timeout(90000),
    method: body || json ? "POST" : "GET", headers: { origin: base, ...(cookie ? { cookie } : {}), ...(json ? { "content-type": "application/json" } : {}) },
    ...(body || json ? { body: body ?? JSON.stringify(json) } : {}) });
}
async function html(path, cookie) {
  const response = await request(path, { cookie }); assert.equal(response.status, 200, path);
  const source = await response.text(); let page = source;
  // Reassemble React's streamed form fragments without executing page scripts.
  for (const match of source.matchAll(/\$RS\("(S:\d+)","(P:\d+)"\)/g)) {
    const opening = `<div hidden id="${match[1]}">`, start = source.indexOf(opening);
    const end = source.lastIndexOf("</div>", match.index);
    if (start >= 0 && end > start) page = page.replace(`<template id="${match[2]}"></template>`, source.slice(start + opening.length, end));
  }
  return page;
}
function forms(page) { return [...page.matchAll(/<form\b[^>]*>([\s\S]*?)<\/form>/g)].map(match => match[1]); }
function inputs(form) {
  return Object.fromEntries([...form.matchAll(/<input\b[^>]*>/g)].map(match => {
    const name = match[0].match(/\bname="([^"]*)"/), value = match[0].match(/\bvalue="([^"]*)"/);
    return name ? [decode(name[1]), decode(value?.[1] ?? "")] : null;
  }).filter(Boolean));
}
async function submit(path, cookie, label, values, staffId) {
  const page = await html(path, cookie);
  const form = forms(page).find(form => form.includes(`>${label}</button>`) && (!staffId || inputs(form).staffId === staffId));
  assert.ok(form, `Missing owner control: ${label}`);
  const data = new FormData();
  for (const [key, value] of Object.entries({ ...inputs(form), ...values })) data.set(key, String(value));
  const response = await request(path, { cookie, body: data });
  assert.ok([200, 303].includes(response.status), `${label}: ${response.status}`);
  const destination = response.headers.get("location") ?? "";
  assert.ok(!destination.includes("error="), `${label}: ${destination}`);
  if (path.startsWith("/calendar/hours")) {
    assert.ok(destination.includes("saved=1"), "Schedule save must return a receipt");
    assert.ok((await html(destination, cookie)).includes("Schedule saved"));
  }
  return response;
}

for (const [kind, noun] of [["salon", "stylist"], ["barbershop", "barber"]]) {
  const fixture = await ownerFixture(`booking-${kind}`, kind.toUpperCase());
  const id = fixture.business.id, cookie = fixture.cookie;
  assert.ok(!(await html("/owner", cookie)).includes("Create website"));
  assert.equal((await request("/api/owner/websites", { cookie, json: { name: "Forbidden" } })).status, 404);
  const hours = `/calendar/hours?businessId=${id}`;
  const services = `/calendar/services?businessId=${id}`;
  assert.ok((await html("/owner", cookie)).includes(`Manage ${noun}s &amp; availability`));
  assert.ok((await html(`/sites/${id}`)).includes(`href="/book/${id}"`));
  assert.ok((await html(`/book/${id}`)).includes("Online booking is not available yet"));
  const location = await request(`/api/Business/${id}/locations`, { cookie, json: { name: "Demo studio", address: "100 Fictional Street", phone_number: "2125550100", email: "studio@example.test" } });
  assert.equal(location.status, 201, await location.text());
  await submit(services, cookie, "Add service", { name: "Demo haircut", durationMinutes: 60, description: "Fictional verification service" });
  await submit(hours, cookie, "Add hours", { dayOfWeek, startTime: "09:00", endTime: "17:00" });
  for (const name of ["Demo Alex", "Demo Morgan"]) await submit(hours, cookie, `Add ${noun}`, { name });
  const page = await html(hours, cookie);
  const staff = [...new Map(forms(page).filter(form => form.includes(">Save name</button>")).map(inputs).map(member => [member.staffId, member])).values()];
  assert.equal(staff.length, 2);
  for (let index = 0; index < staff.length; index++) await submit(hours, cookie, "Add availability", { dayOfWeek, startTime: index ? "13:00" : "09:00", endTime: index ? "17:00" : "12:00" }, staff[index].staffId);
  const site = await html(`/sites/${id}`);
  assert.ok((site.match(new RegExp(`href="/book/${id}"`, "g")) ?? []).length >= 2);
  const bookPage = await html(`/book/${id}`);
  assert.ok(bookPage.includes(`${noun[0].toUpperCase() + noun.slice(1)}<select`));
  const selectOptions = name => [...bookPage.match(new RegExp(`<select[^>]*name="${name}"[^>]*>([\\s\\S]*?)</select>`))[1].matchAll(/<option[^>]*value="([^"]+)"/g)].map(match => match[1]);
  const serviceId = selectOptions("serviceId")[0], locationId = selectOptions("locationId")[0];
  const staffId = staff[0].staffId;
  const query = new URLSearchParams({ date, serviceId, locationId, staffId });
  let available = await (await request(`/api/sites/${id}/booking?${query}`)).json();
  assert.ok(available.times.includes("09:00")); assert.ok(!available.times.includes("12:00"));
  const booking = { serviceId, locationId, staffId, date, startTime: "09:00", firstName: "Fictional", lastName: "Visitor", email: `${kind}-visitor@example.test`, phone: "2125550199", website: "" };
  const response = await request(`/api/sites/${id}/booking`, { json: booking });
  assert.equal(response.status, 201, await response.text());
  available = await (await request(`/api/sites/${id}/booking?${query}`)).json();
  assert.ok(!available.times.includes("09:00"));
  assert.equal((await request(`/api/sites/${id}/booking`, { json: booking })).status, 409);
  assert.ok((await html("/owner", cookie)).includes("Fictional"));
  const foreign = kind === "salon" ? "local-test-business" : "local-website-example-salon";
  assert.equal((await request(`/api/Business/${foreign}/locations`, { cookie })).status, 404);
  await submit(hours, cookie, "Deactivate", {}, staffId);
  assert.ok(!(await html(`/book/${id}`)).includes(`value="${staffId}"`));
  await request("/api/auth/logout", { cookie, json: {} });
  console.log(`PASS ${kind}: visible CTA, owner team/hours forms, public person/time selection, confirmed booking, conflict/isolation checks, and deactivation`);
}
