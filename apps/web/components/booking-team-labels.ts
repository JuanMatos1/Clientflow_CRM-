export function bookingTeamLabels(template: string | null | undefined) {
  if (template === "BARBERSHOP") return { singular: "Barber", plural: "Barbers", add: "Add barber", manage: "Manage barbers & availability" };
  if (template === "SALON") return { singular: "Stylist", plural: "Stylists", add: "Add stylist", manage: "Manage stylists & availability" };
  return { singular: "Staff member", plural: "Schedulable staff names", add: "Add staff name", manage: "Business hours & staff" };
}
