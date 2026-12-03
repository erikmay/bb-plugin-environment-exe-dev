import { describe, expect, it } from "vitest";
import { tailnetServerUrl, type ServerAccessConfig } from "../server-url.js";

const TAILSCALE = {
  routeKind: "private-overlay",
  availability: { status: "available" },
  urls: ["https://bb.tailnet.ts.net"],
};
const CONNECT = {
  routeKind: "relay",
  availability: { status: "available" },
  urls: ["https://me.getbb.app"],
};

function config(
  machineServerUrl: string | null,
  providers: ServerAccessConfig["serverAccess"]["providers"],
): ServerAccessConfig {
  return { generalSettings: { machineServerUrl }, serverAccess: { providers } };
}

describe("tailnetServerUrl", () => {
  it("prefers the manual Server URL", () => {
    expect(tailnetServerUrl(config("https://bb.example.com", [TAILSCALE]))).toBe("https://bb.example.com");
  });

  it("falls back to an available private overlay route such as Tailscale", () => {
    expect(tailnetServerUrl(config(null, [CONNECT, TAILSCALE]))).toBe("https://bb.tailnet.ts.net");
    expect(tailnetServerUrl(config("  ", [TAILSCALE]))).toBe("https://bb.tailnet.ts.net");
  });

  it("skips routes that are unavailable or not on the tailnet", () => {
    expect(
      tailnetServerUrl(config(null, [CONNECT, { ...TAILSCALE, availability: { status: "setup-required" } }])),
    ).toBeNull();
    expect(tailnetServerUrl(config(null, [{ ...TAILSCALE, urls: [] }]))).toBeNull();
  });
});
