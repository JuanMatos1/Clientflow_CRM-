import { getPublicWebsite, isPublicBookingReady } from "../../../../../packages/domain/src/index";
import { bookingTeamLabels } from "../../../components/booking-team-labels";
import { getPublicBookingOptions } from "@project/domain";
import { notFound } from "next/navigation";
import { PublicBookingForm } from "../../../components/business-sites/public-booking-form";
import { BookingLayout } from "../../../components/business-sites/booking-layout";

export const dynamic = "force-dynamic";

export default async function PublicBookingPage({ params }: {
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;
  const site = await getPublicWebsite(businessId);
  if (!site || !site.websiteTemplate) notFound();
  const ready = await isPublicBookingReady(businessId);
  const options = ready ? await getPublicBookingOptions(businessId) : null;

  return <BookingLayout site={{ ...site, websiteTemplate: site.websiteTemplate }}>
    {options && options.services.length && options.locations.length ? <PublicBookingForm
      businessId={options.id}
      businessName={site.name}
      services={options.services}
      locations={options.locations}
      staff={options.bookingStaff}
      staffLabel={bookingTeamLabels(options.websiteTemplate).singular}
      today={new Date().toISOString().slice(0, 10)}
    /> : <section role="status" className="booking-card booking-unavailable"><p className="booking-eyebrow">Let&apos;s find a time</p><h2>Online booking is not available yet</h2><p>Contact {site.name} directly to schedule your appointment.</p><p><a href={"tel:" + site.phone_number.replace(/[^+\d]/g, "")}>{site.phone_number}</a> or <a href={"mailto:" + site.email}>{site.email}</a></p><a href={"/sites/" + encodeURIComponent(businessId) + "#contact"}>Contact the business <span aria-hidden="true">&#8599;</span></a></section>}
  </BookingLayout>;
}
