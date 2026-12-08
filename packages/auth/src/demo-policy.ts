// Server-only, expiring classroom policy. Production remains closed by default.
export function isHostedClassroomConfigured() {
  return process.env.NODE_ENV !== "development" && process.env.CLIENTFLOW_CLASSROOM_DEMO === "1";
}

export function classroomExpiry(now = Date.now()): Date | null {
  if (!isHostedClassroomConfigured()) return null;
  const value = process.env.CLIENTFLOW_DEMO_EXPIRES_AT ?? "";
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(value)) return null;
  const expiry = new Date(value);
  const remaining = expiry.getTime() - now;
  return Number.isFinite(remaining) && remaining > 0 && remaining <= 30 * 86400_000 &&
    expiry.toISOString().replace(".000Z", "Z") === value ? expiry : null;
}

export function demoAccountsEnabled() {
  return process.env.NODE_ENV === "development" || classroomExpiry() !== null;
}

export function classroomAccessBlocked() {
  return isHostedClassroomConfigured() && classroomExpiry() === null;
}
