# AGENTS.md

Operating rules and navigation for coding agents in this repository.

A bb plugin that gives each [bb](https://github.com/get-bb/bb) thread its own
exe.dev VM: created on demand, paused when idle, deleted with the thread. It is
a port of bb's Modal sandbox plugin (`plugins/environment-modal-sandbox`) onto
the exe.dev HTTPS API; keep that shape so upstream changes stay easy to port.

## Hard Guardrails

- **No remote mutations without approval:** Never push, tag, create a `.changeset/*.md` release file, or run marketplace publication commands unless explicitly asked.
- **Releases use Changesets:** Everyday changes land on `main` and are verified by CI (`ci.yml`). Releases trigger **only** when a `.changeset/<kebab-name>.md` file lands on `main` and CI passes (`release.yml` bumps `package.json`, updates `CHANGELOG.md`, tags `vX.Y.Z`, pushes atomically, and creates a GitHub Release). Never tag by hand or move a tag (bb refuses a plugin whose tag moved). See `.changeset/README.md`.
- **Keep `dependencies` runtime-only:** `bb` installs git plugins with `npm install --omit=dev --omit=optional --ignore-scripts`. Never move runtime imports (`@exedev/sdk`, `zod`) into `devDependencies`, and never put host-shimmed packages (`@get-bb/plugin-sdk`, etc.) into `dependencies`.
- **Never test on the user's real bb server:** Use `pnpm check` (unit tests against a fake exe.dev client); never create test threads on the live bb instance. Unit tests never call real exe.dev or Tailscale; only `test/live/` calls exe.dev, and it deletes what it creates.
- **No secrets or artifacts in Git:** Never commit secrets, `dist/`, `node_modules/`, or `.env*`. exe.dev token scope stays `whoami,ls,new,rm,pause,resume,ssh,stat` with `--tag=bb`.

## Commands

| Task                        | Command                                                      |
| --------------------------- | ------------------------------------------------------------ |
| Full check (fast, offline)  | `pnpm check`                                                 |
| Format                      | `pnpm format`                                                |
| Unit tests only             | `pnpm test`                                                  |
| Typecheck only              | `pnpm typecheck`                                             |
| Build plugin bundle         | `pnpm build` (`bb plugin build`)                             |
| Sync SDK type pins          | `pnpm types` (`bb plugin types`)                             |
| Marketplace preflight check | `bb plugin publish --check`                                  |
| Live exe.dev test           | `pnpm run test:live` (needs `EXE_TOKEN` or `EXE_TOKEN_FILE`) |
| Copy, build, reload remote  | `pnpm run remote:reload` / `pnpm run remote:logs`            |

On a remote bb (`BB_REMOTE`, default `bb-remote`), install the copy once: the first `remote:reload` creates `~/Code/bb-plugins/<repo>` there; then `bb plugin install` that path (after `bb plugin remove environment-exe-dev`, which deletes the plugin's settings).

Read the real APIs before using them:
`node_modules/@exedev/sdk/dist/*.d.ts` and
`node_modules/@get-bb/plugin-sdk/bundled-types/bb-plugin-sdk.d.ts`.

## Where Things Are

| Path                                                      | Role                                                                                   |
| --------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `server.ts`                                               | Entry: settings, idle tracking, the pause-idle schedule, registration                  |
| `idle-sweep.ts`                                           | Which machines the schedule pauses (and which suspended VMs it re-pauses)              |
| `configuration.ts`                                        | Settings and their validation                                                          |
| `server-url.ts`                                           | Resolves bb server URL (manual or available private-overlay route)                     |
| `providers/register.ts`, `providers/sandbox-backend.ts`   | Maps the backend onto bb's machine and environment providers (project and projectless) |
| `providers/exe-dev/backend.ts`                            | VM lifecycle: create, suspend, resume, remove, reconcile                               |
| `providers/exe-dev/client.ts`                             | Command executor over `vm.ssh`, VM preparation, tailnet join/leave                     |
| `providers/exe-dev/tailscale.ts`                          | Mints single-use Tailscale auth keys from the OAuth client                             |
| `providers/exe-dev/resource.ts`                           | Persisted machine resource and VM naming                                               |
| `skills/exe-dev-vms/SKILL.md`                             | Skill bb gives agents running inside bb                                                |
| `scripts/remote-dev.sh`                                   | Copy this checkout to a bb server on another machine, build and reload there           |
| `scripts/release-version.ts`                              | Zero-dependency Changesets release and validation script                               |
| `PLUGIN_OVERVIEW.md`, `package.json` `bb`/`bbMarketplace` | Public marketplace listing; keep the description and overview in step                  |

## Invariants

- `create` converges on the launch key (`vmNameForKey`), so retries reuse the
  VM; checkpoint the resource before bootstrapping. `reconcileCleanup` only
  deletes by key.
- `suspend`/`resume`/`remove` are idempotent. A missing VM (404) counts as
  removed in `remove`/`reconcileCleanup` and is an error in `suspend`/`resume`.
- The resource pins the exe.dev account email; refuse lifecycle calls for
  another account. Never store secrets in the resource (every plugin can read
  it).
- Secrets reach a VM only as 0600 files that the same script deletes. The
  exe.dev exec API has no stdin, so they briefly show in the VM's process
  list: send only short-lived ones (bootstrap stdin, single-use Tailscale
  keys), and only when needed.
- No VM keeps running behind a machine bb shows as suspended: pauses retry, a
  failed resume pauses again, the sweep repairs the rest.
- Never idle-pause a machine with a running turn, or right after the bb server
  was frozen or restarted. bb's suspend interrupts running turns.
- Every exe.dev call has a timeout.

## Storage

Settings live in bb's settings store; bb keeps the secret ones (`apiToken`,
`tailscaleOAuthClientSecret`) as 0600 files in
`<dataDir>/plugins/environment-exe-dev/secrets/`. Idle clocks and the last
sweep time are kv records. The plugin keeps no files of its own, so it does
not use `bb.storage.experimental_directory()`; use that for any future
cache, download or export, not for settings.

## Upgrading to a newer bb

Run `pnpm types` (`bb plugin types`) with the new bb installed, then `pnpm install`, and fix
what `pnpm check` reports. Then diff the upstream files this port follows
against the last release you checked:

- `plugins/environment-modal-sandbox/` (`server.ts`, `providers/`)
- `plugins/environment-personal-workspace/server.ts`
- `apps/server/src/assets/install-machine.sh` (what bootstrap needs on a VM)
- `plugins/bb-guide/skills/bb-plugin-authoring/references/backend-machines.md`

Port behaviour changes; keep Modal-specific parts out. If `experimental_`
APIs lose the prefix, rename the calls.

## Verification Gate

1. **Always:** `pnpm check` must pass (format, type-aware lint, TypeScript 7 typecheck, Vitest suite, and changeset validation).
2. **Before release / install:** `pnpm build` (`bb plugin build`) and `bb plugin publish --check` must pass cleanly. CI (`ci.yml`) runs checks on every push/PR; `live.yml` runs the live test when `providers/`, `configuration.ts`, or `pnpm-lock.yaml` changes and weekly (secret `EXE_TOKEN`).
