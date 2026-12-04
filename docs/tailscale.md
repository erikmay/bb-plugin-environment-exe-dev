# Tailscale

A VM needs a route to your bb server. Without bb connect, serve bb on your
tailnet and let every VM join it.

## Serve bb on your tailnet

Preferably with bb's Tailscale plugin:

    bb plugin install tailscale
    bb tailscale setup

It serves `https://<machine>.<tailnet>.ts.net` and puts the `tailscale` route
in Settings → Machines. Without the plugin, serve bb by hand and set
Settings → Machines → Server URL to the ts.net address:

    tailscale serve --https=443 http://127.0.0.1:38886

## How a VM joins

With a Tailscale OAuth client configured (`tailscaleOAuthClientId` and
`tailscaleOAuthClientSecret`), the plugin installs Tailscale on each VM and
joins it to your tailnet before bb bootstraps its daemon:

1. It asks the VM for its Tailscale state first. A VM that is connected and
   reaches the bb server gets no key at all.
2. Otherwise it mints a fresh auth key through the Tailscale API: single use,
   ephemeral, pre-approved, with `tailscaleTags`, valid for five minutes.
3. The VM runs `tailscale up --reset --force-reauth` with that key,
   `--advertise-tags`, `--shields-up` and `--accept-routes=false`, then must
   reach the bb server within 30 seconds: Settings → Machines → Server URL
   if set, else the first available private route such as the Tailscale
   plugin's Serve address.

This also repairs a VM whose ephemeral node expired while it was paused
(Tailscale removes offline ephemeral nodes after 30 to 60 minutes). Before a
running VM is deleted, the plugin runs `tailscale logout`, so its node
disappears at once.

## OAuth client and tailnet policy

Create the OAuth client in the Tailscale admin (Settings → Trust credentials
→ OAuth client) with the **Auth Keys: write** scope and your sandbox tag.
Limit the tag in your policy to the bb server only:

```jsonc
"tagOwners": { "tag:bb-server": ["autogroup:admin"], "tag:bb-sandbox": ["autogroup:admin"] },
"grants": [
  { "src": ["autogroup:member"], "dst": ["tag:bb-server"], "ip": ["tcp:443"] },
  { "src": ["tag:bb-sandbox"], "dst": ["tag:bb-server"], "ip": ["tcp:443"] },
],
```

Untagged VMs would act as you on the tailnet, so `tailscaleTags` must list at
least one tag (default `tag:bb-sandbox`).
