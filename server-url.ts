/** The parts of `bb.sdk.system.config()` that say how machines reach bb. */
export interface ServerAccessConfig {
  generalSettings: { machineServerUrl: string | null };
  serverAccess: {
    providers: ReadonlyArray<{
      routeKind: string;
      availability: { status: string };
      urls: readonly string[];
    }>;
  };
}

/**
 * The bb server address a VM checks over the tailnet after it joins: the
 * manual Server URL (Settings → Machines), else the first available private
 * overlay route in the Settings → Machines order, such as the Tailscale
 * plugin's Serve address. bb fills `machineServerUrl` only from the manual
 * route, so without this a Tailscale-only setup has no address.
 */
export function tailnetServerUrl(config: ServerAccessConfig): string | null {
  const manual = config.generalSettings.machineServerUrl;
  if (manual !== null && manual.trim().length > 0) return manual;
  for (const provider of config.serverAccess.providers) {
    if (provider.routeKind !== "private-overlay") continue;
    if (provider.availability.status !== "available") continue;
    const url = provider.urls[0];
    if (url !== undefined && url.length > 0) return url;
  }
  return null;
}
