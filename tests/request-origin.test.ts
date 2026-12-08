import { afterEach, describe, expect, it, vi } from "vitest";
import { isSameOrigin } from "../apps/web/app/api/request-origin";
afterEach(() => vi.unstubAllEnvs());
const suffix = "example.westus3.azurecontainerapps.io";
const app = `clientflow.${suffix}`;
const revision = `clientflow--r15.${suffix}`;
function azure() {
  vi.stubEnv("CONTAINER_APP_NAME", "clientflow");
  vi.stubEnv("CONTAINER_APP_ENV_DNS_SUFFIX", suffix);
  vi.stubEnv("CONTAINER_APP_HOSTNAME", revision);
}
const request = (origin: string, host: string, forwarded?: string) => new Request("http://0.0.0.0:3000/api/auth/setup-password", {
  headers: { origin, host, ...(forwarded === undefined ? {} : { "x-forwarded-host": forwarded }) },
});
describe("same-origin requests behind Azure HTTPS ingress", () => {
  it("accepts the exact public and staged origins despite an internal URL", () => {
    azure();
    for (const host of [app, revision]) {
      expect(isSameOrigin(request(`https://${host}`, host))).toBe(true);
      expect(isSameOrigin(request(`https://${host}`, "internal", host))).toBe(true);
    }
  });
  it("rejects foreign, spoofed, cross-host, insecure and malformed origins", () => {
    azure();
    for (const [origin, host] of [["https://evil.test", "evil.test"], [`https://${app}`, revision],
      [`http://${app}`, app], [`https://${app}/path`, app], ["null", app], [`https://${app}:444`, app]]) {
      expect(isSameOrigin(request(origin, host, host))).toBe(false);
    }
    expect(isSameOrigin(request(`https://${app}`, app, `${app}, evil.test`))).toBe(false);
  });
  it("fails closed on incomplete or mismatched Azure metadata", () => {
    azure(); vi.stubEnv("CONTAINER_APP_NAME", "other");
    expect(isSameOrigin(request(`https://${app}`, app))).toBe(false);
    vi.stubEnv("CONTAINER_APP_ENV_DNS_SUFFIX", "evil.test");
    expect(isSameOrigin(request(`https://${app}`, app))).toBe(false);
  });
  it("preserves ordinary local same-origin behavior without trusting host headers", () => {
    vi.stubEnv("CONTAINER_APP_HOSTNAME", "");
    expect(isSameOrigin(new Request("http://localhost/api", { headers: { origin: "http://localhost" } }))).toBe(true);
    expect(isSameOrigin(request("https://evil.test", "evil.test", "evil.test"))).toBe(false);
    expect(isSameOrigin(new Request("http://localhost/api"))).toBe(false);
  });
});
