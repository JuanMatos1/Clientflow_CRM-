import type { CSSProperties, ReactNode } from "react";
import type { PublicSiteDetails } from "./business-website";
import { defaultWebsiteContent } from "../../../../packages/domain/src/website-content";
import { resolvedWebsiteColors } from "../../../../packages/domain/src/website-colors";
import "./booking.css";

export function BookingLayout({ site, children }: { site: PublicSiteDetails & { id: string }; children: ReactNode }) {
  const content = site.websiteContent ?? defaultWebsiteContent(site.websiteTemplate);
  const colors = resolvedWebsiteColors(site.websiteTemplate, content.textColor, content.colors);
  const style = Object.fromEntries(Object.entries(colors).map(([key, value]) => ["--booking-" + key, value])) as CSSProperties;
  Object.assign(style, { "--booking-font": content.fontFamily === "SERIF" ? "Georgia, 'Times New Roman', serif" : "Arial, Helvetica, sans-serif", "--booking-scale": content.textScale === "SMALL" ? "0.9" : content.textScale === "LARGE" ? "1.1" : "1" });
  const website = "/sites/" + encodeURIComponent(site.id);
  return <div className={"booking-page booking-theme-" + site.websiteTemplate.toLowerCase()} style={style}>
    <div className="booking-shell">
      <header className="booking-nav"><a href={website} className="booking-brand"><span className="booking-brand-mark" aria-hidden="true">{site.name.slice(0, 1)}</span><span>{site.name}</span></a><a href={website} className="booking-back"><span aria-hidden="true">&#8592;</span> Back to website</a></header>
      <main className="booking-layout">
        <aside className="booking-intro"><p className="booking-eyebrow">A time that works for you</p><h1>Your next<br /><em>appointment.</em></h1><p className="booking-intro-copy">Make a little room in your day. Choose your service and find a time with {site.name}.</p><div className="booking-business-info"><h2>Plan your visit</h2>{site.publicAddress && <p>{site.publicAddress}</p>}<p>Appointment times follow the business&apos;s local schedule.</p><a href={"tel:" + site.phone_number.replace(/[^+\d]/g, "")}>{site.phone_number}</a><a href={"mailto:" + site.email}>{site.email}</a></div><p className="booking-intro-note">Need a hand? Contact the business directly and we&apos;ll help you plan your visit.</p></aside>
        <div className="booking-content">{children}</div>
      </main>
      <footer className="booking-footer"><span>{site.name}</span><a href={website}>Return to the website <span aria-hidden="true">&#8599;</span></a></footer>
    </div>
  </div>;
}
