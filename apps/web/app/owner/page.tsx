import { currentUserId } from "@project/auth";
import { getUser, listOwnerDashboardBusinesses } from "@project/domain";
import { upcomingOwnerAppointments } from "../../../../packages/domain/src/bakery";

import { notFound, redirect } from "next/navigation";
import Link from "../../components/app-link";
import { canContactDeveloper, DEMO_PLANS, hasCrmAccess, hasWebsiteAccess, ownerWorkspaceHref } from "../../../../packages/domain/src/subscription-access";
import { OwnerWorkspace } from "../../components/owner-workspace";
import { MessageDeveloper } from "../../components/message-developer";
import "./owner-dashboard.css";

import { bookingTeamLabels } from "../../components/booking-team-labels";

export const dynamic = "force-dynamic";

function DashboardIcon({ kind }: { kind: "website" | "customers" | "scheduling" | "account" }) {
  const paths = {
    website: "M4 4h16v16H4z M4 9h16 M7 6.5h.01 M10 6.5h.01 M8 13h8 M8 16h5",
    customers: "M16 20v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M10 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6 M17 5a3 3 0 0 1 0 6 M20 20v-2a4 4 0 0 0-3-3.87",
    scheduling: "M5 5h14v15H5z M8 3v4 M16 3v4 M5 10h14 M8 14h2 M14 14h2 M8 17h2",
    account: "M4 6h16 M4 12h16 M4 18h16 M8 4v4 M16 10v4 M10 16v4",
  };
  return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={paths[kind]} /></svg>;
}

function Tool({ href, title, description }: { href: string; title: string; description: string }) {
  return <Link className="od-tool" href={href}><div><h3>{title}</h3><p>{description}</p></div><span aria-hidden="true">→</span></Link>;
}

export default async function OwnerDashboardPage({ searchParams }: { searchParams: Promise<{ businessId?: string | string[] }> }) {
  const userId = await currentUserId();
  if (!userId) redirect("/login");

  const user = await getUser(userId);
  if (!user) redirect("/login");
  if (user.isDeveloper) redirect("/");

  const { businessId } = await searchParams;
  if (businessId !== undefined && (typeof businessId !== "string" || !businessId)) notFound();
  const businesses = await listOwnerDashboardBusinesses(userId);
  const business = businessId === undefined ? businesses[0] : businesses.find(item => item.id === businessId);
  if (businessId !== undefined && !business) notFound();
  if (!business) return <main className="od-empty"><h1>Your business dashboard</h1><p>No business workspace is linked to your account.</p><p>Contact your Clientflow developer to get access.</p></main>;
  const query = `?businessId=${encodeURIComponent(business.id)}`;
  const subscription = business.demoSubscription;
  const planName = subscription ? DEMO_PLANS[subscription.plan].label : "Website service";
  const supportEligible = canContactDeveloper(subscription);
  const websiteAccess = hasWebsiteAccess(subscription), crmAccess = hasCrmAccess(subscription);
  const upcoming = crmAccess ? await upcomingOwnerAppointments(userId, business.id) : [];
  const status = !subscription ? "Legacy access" : subscription.status === "ACTIVE" ? websiteAccess ? subscription.cancelAtPeriodEnd ? "Cancellation scheduled" : "Active" : subscription.cancelAtPeriodEnd ? "Canceled" : "Expired"
    : ({ PENDING: "Pending activation", CANCELED: "Canceled", PAST_DUE: "Payment overdue" }[subscription.status] ?? "Unavailable");
  return <OwnerWorkspace business={business} active="home"><main className="owner-dashboard">
    <header className="od-intro"><div><p className="od-eyebrow">Your business, in one place</p><h1>Business dashboard</h1><p>Manage your website, care for your customers, and find your next step.</p></div><span className={`od-status ${websiteAccess ? "od-status-active" : ""}`}>{status}</span></header>
    {businesses.length > 1 && <nav aria-label="Choose your business" className="od-switcher">{businesses.map(item => <Link key={item.id} href={ownerWorkspaceHref(item)} aria-current={item.id === business.id ? "page" : undefined}>{item.name}</Link>)}</nav>}
    <section className="od-notice od-live-website" aria-labelledby="od-live-website-heading">
      <div><h2 id="od-live-website-heading">Live website</h2><p className="od-live-business">{business.name}</p>{business.websiteTemplate ? <p>This is the live website your customers see. Open it to use booking, shopping, and contact features available for your business.</p> : <p>Your live website is not configured yet. Contact your developer to complete the setup.</p>}</div>
      {business.websiteTemplate && <a className="od-button" href={`/sites/${encodeURIComponent(business.id)}`} target="_blank" rel="noopener noreferrer" aria-describedby="od-live-website-tab">Open live website <span aria-hidden="true">↗</span><span id="od-live-website-tab" className="sr-only">Opens in a new tab</span></a>}
    </section>
    {!websiteAccess && <aside className="od-notice"><div><h2>Your dashboard is still available</h2><p>Your {planName} subscription is {status.toLowerCase()}. You can still edit and publish your website within its image allowance. CRM and managed work require an active eligible plan.</p></div><Link href={`/subscription${query}`} className="od-button">Manage subscription <span aria-hidden="true">→</span></Link></aside>}
    <section className="od-group od-support" aria-labelledby="od-support-heading">
      <div><h2 id="od-support-heading">Support inquiries</h2><p className="od-support-description">Ask your developer for help or request changes to your website. Send a subject and message, and follow replies in your conversation.</p></div>
      <div className="od-support-actions">{supportEligible ? <MessageDeveloper businessId={business.id} businessName={business.name} label="Send support inquiry" /> : <><p className="od-locked">Complete checkout to send your first support inquiry.</p><Link href={`/subscription${query}`} className="od-button">Activate your service</Link></>}<Link href={`/change-requests${query}`} className="od-support-history">View inquiries & replies</Link></div>
    </section>
    <div className="od-grid">
      {business.websiteTemplate === "BAKERY" && <section className="od-group" aria-labelledby="od-bakery"><h2 id="od-bakery">Bakery shop</h2><p>Products, delivery, and customer orders</p><Tool href={`/products${query}`} title="Products" description="Set prices, stock, and photos from your website." /><Tool href={`/orders/settings${query}`} title="Delivery settings" description="Set ZIP-code zones, approximate distances, and delivery fees." /><Tool href={`/orders${query}`} title="Customer orders" description="See purchases and update preparation and delivery progress." /></section>}
      <section className="od-group" aria-labelledby="od-website"><div className="od-group-heading"><span className="od-icon" aria-hidden="true">▤</span><div><h2 id="od-website">Website</h2><p>Your online presence</p></div></div>
        {business.websiteTemplate ? <><Tool href={`/businesses/${encodeURIComponent(business.id)}/website`} title="Edit website" description="Update text, colors, photos, and sections. Available on every plan." /><Tool href={`/website${query}`} title="Website preview" description="Preview the design. Use Open live website above to try customer features." />{websiteAccess && <Tool href={`/inquiries${query}`} title="Website inquiries" description="Read messages sent through your contact form." />}{!websiteAccess && <p className="od-locked">Website editing stays available. Website inquiries require an active plan.</p>}</> : <p className="od-locked">Your website is not configured yet. Contact your developer to complete the setup.</p>}
      </section>
      <section className="od-group" aria-labelledby="od-customers"><div className="od-group-heading"><span className="od-icon" aria-hidden="true">♧</span><div><h2 id="od-customers">Customers</h2><p>Relationships and shared context</p></div></div>
        {crmAccess ? <><Tool href={`/customers${query}`} title="Customer directory" description="Find, add, and update customer details." /><Tool href={`/notes${query}`} title="Customer notes" description="Review conversations and shared notes." /></> : <p className="od-locked">Customer tools require an active Website + standard CRM or Managed service plan.</p>}
      </section>
      <section className="od-group" aria-labelledby="od-scheduling"><div className="od-group-heading"><span className="od-icon" aria-hidden="true">▦</span><div><h2 id="od-scheduling">Scheduling</h2><p>Appointments and availability</p></div></div>
        {crmAccess ? <><h3>Upcoming appointments</h3>{upcoming.length ? <ul>{upcoming.map(appointment => <li key={appointment.id}><Link href={`/calendar${query}&month=${appointment.appointment_date.toISOString().slice(0, 7)}`}>{appointment.customer.first_name} {appointment.customer.last_name} · {appointment.appointment_date.toISOString().slice(0, 10)} at {appointment.start_time.toISOString().slice(11, 16)} · {appointment.appointment_services.map(s => s.service_name_at_booking).join(", ")} · {appointment.location.name}</Link></li>)}</ul> : <p>No upcoming appointments. Share your website's booking link after completing the booking setup.</p>}<p className="od-footnote">Appointment times use your business's entered local time.</p><Tool href={`/calendar${query}`} title="Appointment calendar" description="See appointments and choose a customer to schedule." /><Tool href={`/calendar/locations${query}`} title="Business locations" description="Add the places where customers attend appointments." /><Tool href={`/calendar/services${query}`} title="Bookable services" description="Manage the services customers can book." /><Tool href={`/calendar/hours${query}`} title={bookingTeamLabels(business.websiteTemplate).manage} description="Add team members, set opening hours, and manage when each person is available." /></> : <p className="od-locked">Scheduling requires an active Website + standard CRM or Managed service plan.</p>}
      </section>
      <section className="od-group" aria-labelledby="od-account"><div className="od-group-heading"><span className="od-icon" aria-hidden="true">≡</span><div><h2 id="od-account">Account & support</h2><p>{subscription ? DEMO_PLANS[subscription.plan].label : "Existing workspace access"}</p></div></div>
        <Tool href={`/change-requests${query}`} title="Messages" description="Read your support inquiries and developer replies." />
        <Tool href="/notifications" title="Notifications" description="Read developer replies and open your conversations." />
        <Tool href={`/subscription${query}`} title={planName} description="Review your subscription, access, and billing history." />{subscription?.plan === "MANAGED" && websiteAccess ? <Tool href={`/managed-service${query}`} title="Managed content changes" description="Ask your developer for updates and follow progress." /> : <p className="od-locked">Managed content requests are included with an active Managed service plan.</p>}
      </section>
    </div>
  </main></OwnerWorkspace>;
}
