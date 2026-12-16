import { z } from "zod"
import type { TailnetSettings } from "../../configuration.js"

const API = "https://api.tailscale.com/api/v2"
const KEY_EXPIRY_SECONDS = 300
const REQUEST_TIMEOUT_MS = 30_000

const tokenBodySchema = z.object({ access_token: z.string() })
const keyBodySchema = z.object({ key: z.string() })
const errorBodySchema = z.object({ message: z.string() })

export type Fetch = (input: string, init?: RequestInit) => Promise<Response>

/**
 * A fresh auth key for one join: single use, ephemeral, pre-approved, tagged,
 * valid for five minutes. A VM can read whatever reaches it (an agent runs
 * there with full permissions), so only a key that the join spends and that
 * expires minutes later is worth sending.
 */
export async function authKeyForJoin(tailnet: TailnetSettings, options: { fetch?: Fetch; signal?: AbortSignal } = {}): Promise<string> {
  const fetchImpl = options.fetch ?? fetch
  const signal = AbortSignal.any([options.signal ?? new AbortController().signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)])
  const tokenResponse = await fetchImpl(`${API}/oauth/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: tailnet.clientId,
      client_secret: tailnet.clientSecret,
      grant_type: "client_credentials"
    }),
    signal
  })
  if (!tokenResponse.ok) {
    throw new Error(
      `Tailscale refused the OAuth client (HTTP ${tokenResponse.status}). Check tailscaleOAuthClientId and tailscaleOAuthClientSecret.`
    )
  }
  const tokenParsed = tokenBodySchema.safeParse(await tokenResponse.json())
  if (!tokenParsed.success) throw new Error("Tailscale returned no OAuth access token.")
  const accessToken = tokenParsed.data.access_token
  const keyResponse = await fetchImpl(`${API}/tailnet/-/keys`, {
    method: "POST",
    headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json" },
    body: JSON.stringify({
      capabilities: {
        devices: {
          create: { reusable: false, ephemeral: true, preauthorized: true, tags: tailnet.tags }
        }
      },
      expirySeconds: KEY_EXPIRY_SECONDS,
      // Tailscale allows only letters, digits, spaces and dashes here.
      description: "bb exe-dev VM"
    }),
    signal
  })
  if (!keyResponse.ok) {
    const detail = await apiMessage(keyResponse)
    throw new Error(
      `Tailscale did not create an auth key (HTTP ${keyResponse.status}${detail}). The OAuth client needs the auth_keys scope and must own ${tailnet.tags.join(", ")}.`
    )
  }
  const keyParsed = keyBodySchema.safeParse(await keyResponse.json())
  if (!keyParsed.success || !keyParsed.data.key.startsWith("tskey-auth-")) {
    throw new Error("Tailscale returned no auth key.")
  }
  return keyParsed.data.key
}

/** Tailscale's own error message, e.g. ": invalid description" (never secrets). */
async function apiMessage(response: Response): Promise<string> {
  try {
    const parsed = errorBodySchema.safeParse(await response.json())
    return parsed.success ? `: ${parsed.data.message.slice(0, 200)}` : ""
  } catch {
    return ""
  }
}
