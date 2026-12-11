"use client";

import { useEffect, useState, type FormEvent } from "react";

type ServiceOption = { id: string; name: string; description: string; duration_minutes: number };
type LocationOption = { id: string; name: string; address: string };
type StaffOption = { id: string; name: string };

function displayTime(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  return `${hours % 12 || 12}:${minutes.toString().padStart(2, "0")} ${hours >= 12 ? "PM" : "AM"}`;
}

export function PublicBookingForm({ businessId, businessName, services, locations, staff, today, staffLabel = "Staff member" }: {
  businessId: string;
  businessName: string;
  services: ServiceOption[];
  locations: LocationOption[];
  staff: StaffOption[];
  today: string;
  staffLabel?: string;
}) {
  const [availabilityRevision, refreshAvailability] = useState(0);
  const [serviceId, setServiceId] = useState("");
  const [locationId, setLocationId] = useState("");
  const [staffId, setStaffId] = useState("");
  const [date, setDate] = useState(today);
  const [startTime, setStartTime] = useState("");
  const [slots, setSlots] = useState<string[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [confirmation, setConfirmation] = useState("");

  useEffect(() => {
    setStartTime("");
    if (!serviceId || !locationId || !date) {
      setSlots([]);
      return;
    }
    const controller = new AbortController();
    const query = new URLSearchParams({ serviceId, locationId, staffId, date });
    setLoadingSlots(true);
    fetch(`/api/sites/${encodeURIComponent(businessId)}/booking?${query}`, {
      cache: "no-store",
      signal: controller.signal,
    }).then(async (response) => {
      const body = await response.json();
      if (!response.ok) throw new Error(body?.error?.message ?? "Available times could not be loaded.");
      return body as { times: string[] };
    }).then((body) => {
      setSlots(body.times);
    }).catch((reason: unknown) => {
      if (reason instanceof Error && reason.name !== "AbortError") {
        setSlots([]);
        setError(reason.message);
      }
    }).finally(() => {
      if (!controller.signal.aborted) setLoadingSlots(false);
    });
    return () => controller.abort();
  }, [businessId, date, locationId, serviceId, staffId, availabilityRevision]);

  useEffect(() => { setConfirmation(""); setError(""); }, [date, locationId, serviceId, staffId]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError("");
    setConfirmation("");
    const formData = new FormData(event.currentTarget);
    const body = Object.fromEntries(formData.entries());
    try {
      const response = await fetch(`/api/sites/${encodeURIComponent(businessId)}/booking`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result?.error?.message ?? "Your appointment could not be booked.");
      setConfirmation(`Your appointment with ${businessName} is confirmed for ${date} at ${displayTime(startTime)}.`);
      setStartTime("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Your appointment could not be booked.");
    } finally {
      refreshAvailability(value => value + 1);
      setPending(false);
    }
  }

  return <form onSubmit={submit} className="booking-card" aria-label="Appointment booking">
    {error ? <p role="alert" className="booking-feedback booking-error">{error}</p> : null}
    {confirmation ? <p role="status" className="booking-feedback booking-success">{confirmation}</p> : null}
    <section className="booking-form-section" aria-labelledby="booking-appointment-heading">
      <div className="booking-section-heading"><span className="booking-step" aria-hidden="true">01</span><h2 id="booking-appointment-heading">Your appointment</h2></div>
      <div className="booking-fields">
        <label className="booking-field">Service<select required value={serviceId} onChange={event => setServiceId(event.target.value)} name="serviceId"><option value="">Choose a service</option>{services.map(service => <option key={service.id} value={service.id}>{service.name} ({service.duration_minutes} min)</option>)}</select></label>
        <label className="booking-field">Location<select required value={locationId} onChange={event => setLocationId(event.target.value)} name="locationId"><option value="">Choose a location</option>{locations.map(location => <option key={location.id} value={location.id}>{location.name}{location.address ? " \u00b7 " + location.address : ""}</option>)}</select></label>
        {staff.length ? <label className="booking-field booking-field-wide">{staffLabel}<select value={staffId} onChange={event => setStaffId(event.target.value)} name="staffId"><option value="">Any available {staffLabel.toLowerCase()}</option>{staff.map(member => <option key={member.id} value={member.id}>{member.name}</option>)}</select></label> : null}
        <label className="booking-field">Date<input required type="date" min={today} value={date} onChange={event => setDate(event.target.value)} name="date" /></label>
        <label className="booking-field">Available time<select required value={startTime} onChange={event => setStartTime(event.target.value)} name="startTime" disabled={!slots.length || loadingSlots}><option value="">{loadingSlots ? "Loading available times..." : "Choose a time"}</option>{slots.map(time => <option value={time} key={time}>{displayTime(time)}</option>)}</select></label>
      </div>
      {!loadingSlots && serviceId && locationId && !slots.length && !error ? <p role="status" className="booking-help">No available times for this selection. Try another date or {staffLabel.toLowerCase()}.</p> : null}
      {loadingSlots && <p role="status" className="booking-help">Finding available times...</p>}
    </section>
    <fieldset className="booking-form-section">
      <legend><span className="booking-step" aria-hidden="true">02</span>Your details</legend>
      <div className="booking-fields">
        <label className="booking-field">First name<input name="firstName" required maxLength={100} autoComplete="given-name" /></label>
        <label className="booking-field">Last name<input name="lastName" required maxLength={100} autoComplete="family-name" /></label>
        <label className="booking-field">Email<input name="email" type="email" required maxLength={254} autoComplete="email" /></label>
        <label className="booking-field">Phone<input name="phone" type="tel" required maxLength={30} autoComplete="tel" /></label>
      </div>
    </fieldset>
    <label aria-hidden="true" className="sr-only">Leave blank<input name="website" tabIndex={-1} autoComplete="off" /></label>
    <button disabled={pending || loadingSlots || !startTime} aria-busy={pending} className="booking-submit"><span>{pending ? "Confirming..." : "Book appointment"}</span><span aria-hidden="true">&#8599;</span></button>
    <p className="booking-receipt">Your booking is confirmed immediately. Please contact the business directly if you need to change it.</p>
  </form>;
}
