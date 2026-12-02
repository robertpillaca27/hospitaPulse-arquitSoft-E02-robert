import { afterEach, describe, expect, it, vi } from "vitest";

import { apiUrl } from "../src/lib/api/base";

describe("API URL", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it.each(["localhost", "127.0.0.1"])(
    "uses the browser host for local sessions on %s",
    (host) => {
      vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", "http://127.0.0.1:8000");
      vi.stubGlobal("window", { location: new URL(`http://${host}:3000`) });

      expect(apiUrl("/auth/me")).toBe(`http://${host}:8000/api/v1/auth/me`);
    },
  );

  it("uses the configured AWS load balancer instead of port 8000", () => {
    vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", "http://example.elb.amazonaws.com");
    vi.stubGlobal("window", { location: new URL("http://example.elb.amazonaws.com") });

    expect(apiUrl("/auth/me")).toBe("http://example.elb.amazonaws.com/api/v1/auth/me");
  });

  it("keeps HTTPS tunnel requests on the same origin", () => {
    vi.stubEnv("NEXT_PUBLIC_API_BASE_URL", "http://example.elb.amazonaws.com");
    vi.stubGlobal("window", { location: new URL("https://example.trycloudflare.com") });

    expect(apiUrl("/auth/me")).toBe("/api/v1/auth/me");
  });
});
