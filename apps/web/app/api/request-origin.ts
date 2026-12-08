// Azure terminates HTTPS before Next.js reconstructs its internal request URL.
// Platform metadata is trusted configuration; arbitrary forwarding headers are not.
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const revisionHost = process.env.CONTAINER_APP_HOSTNAME;
  if (!revisionHost) return origin === new URL(request.url).origin;
  const app = process.env.CONTAINER_APP_NAME ?? "";
  const suffix = process.env.CONTAINER_APP_ENV_DNS_SUFFIX ?? "";
  if (!/^[a-z0-9][a-z0-9-]*$/.test(app) ||
    !/^[a-z0-9.-]+\.azurecontainerapps\.io$/.test(suffix) ||
    !revisionHost.startsWith(`${app}--`) || !revisionHost.endsWith(`.${suffix}`)) return false;
  let parsed: URL;
  try { parsed = new URL(origin); } catch { return false; }
  if (parsed.origin !== origin || parsed.protocol !== "https:" ||
    ![revisionHost, `${app}.${suffix}`].includes(parsed.host)) return false;
  const requestHost = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  return requestHost === parsed.host;
}
