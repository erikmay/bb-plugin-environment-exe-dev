# exe.dev VMs

Run each bb thread in its own exe.dev VM that pauses after 15 idle minutes and resumes on your next message.

![exe.dev VM in the new-thread environment picker](screenshots/environment-picker.png)

Pick **exe.dev VM** when you start a thread, and the agent works on a full
Linux VM in your [exe.dev](https://exe.dev) account instead of your own
computer. bb creates the VM, installs its daemon and checks out the project.
The VM pauses when idle and is deleted with its last thread.

## What you get

- **One VM per thread:** the machine shows as "exe.dev VM xxxxxx" under the
  composer.
- **With or without a project:** in a project the VM gets a project checkout;
  with "No project" it gets a personal workspace directory.
- **Pause when idle:** after 15 idle minutes (configurable) the VM pauses with
  its memory and disk kept; the next message resumes it. A VM whose agent is
  still working is never paused.
- **Cleaned up with the thread:** archiving the last thread on a VM deletes it.
- **No session cap:** exe.dev VMs are ordinary long-lived VMs with persistent
  disks and real SSH, unlike Modal (24 h) or Vercel Sandbox.
- **Optional tailnet join:** with a Tailscale OAuth client, each VM joins your
  tailnet with its own single-use key.

![The plugin's settings: exe.dev API token and Tailscale OAuth client](screenshots/settings.png)

## Requirements

- bb ≥ 0.52.
- An exe.dev account and a tag-scoped exe.dev API token (see Install).
- A route from the VM to your bb server: **bb connect** (Settings → bb
  connect), or **Tailscale** with a Tailscale account and OAuth client (see
  [docs/tailscale.md](docs/tailscale.md)).
- Agent logins on the VM, because your local Claude Code / Codex login does
  not travel with it: bb's Account Pooler plugin, or `CLAUDE_CODE_OAUTH_TOKEN`
  (from `claude setup-token`) under Settings → Environment variables.

## Install

From the bb marketplace (bb-community):

    bb plugin install environment-exe-dev

Or straight from GitHub:

    bb plugin install git:https://github.com/erikmay/bb-plugin-environment-exe-dev.git

Then create an API token that can only manage VMs tagged `bb`:

    ssh exe.dev "ssh-key generate-api-key --label=bb --tag=bb \
      --cmds='whoami,ls,new,rm,pause,resume,ssh,stat' --exp=365d --json"

Paste the `token` into Settings → Plugins → exe.dev VMs → **apiToken**, or:

    bb plugin config environment-exe-dev set apiToken <token>

From the CLI, `bb thread spawn --environment-provider exe-dev` (or
`exe-dev-workspace` without a project) starts a thread on a new VM, and
`bb machine create --provider exe-dev` makes a standalone machine.

## Settings

| Setting                      | Default          | Meaning                                                                                    |
| ---------------------------- | ---------------- | ------------------------------------------------------------------------------------------ |
| `apiToken`                   | –                | exe.dev API token (secret)                                                                 |
| `tailscaleOAuthClientId`     | empty            | Tailscale OAuth client ID; with the secret, every VM joins your tailnet                    |
| `tailscaleOAuthClientSecret` | empty            | That client's secret, `tskey-client-…` (secret)                                            |
| `tailscaleTags`              | `tag:bb-sandbox` | Tags every VM joins with (at least one)                                                    |
| `idleMinutes`                | `15`             | Pause a VM after this many idle minutes; `0` never pauses                                  |
| `cpu`                        | `0`              | CPUs for new VMs; `0` uses exe.dev's default                                               |
| `memory`                     | empty            | Memory for new VMs, e.g. `8GB`; empty uses exe.dev's default                               |
| `disk`                       | empty            | Disk for new VMs, e.g. `50GB`; empty uses exe.dev's default                                |
| `image`                      | empty            | Image for new VMs; empty uses exeuntu, which ships Claude Code, Codex, git and build tools |

## How it works

1. `create` makes a VM named `bb-<hash of bb's launch key>` (retries reuse it),
   then installs Node.js 26.15.1 when missing or older and enables a persistent systemd user
   session so bb's daemon runs as a service.
2. bb's own bootstrap installs and enrolls its daemon through the plugin's
   command runner (`vm.ssh`; stdin goes through a temporary 0600 file).
3. Pause and resume map to exe.dev `pause`/`resume`. Delete maps to `rm`.
4. Idle tracking runs on your bb server, like bb's Modal plugin. **If the bb
   server is asleep or stopped, nothing pauses idle VMs.**

With a Tailscale OAuth client set, each VM joins your tailnet as an ephemeral,
tagged node with a fresh five-minute key before bb bootstraps, and logs out
before it is deleted. Setup, the join steps and a tailnet policy are in
[docs/tailscale.md](docs/tailscale.md).

## Notes

- Experimental: built on bb's `experimental_machines` /
  `experimental_environments` plugin APIs, which may change, so a bb update
  can require a plugin update. Not affiliated with exe.dev or bb.

### Security

- Agents on a VM run with the permission mode you choose (often Full Access)
  and can read everything on that VM, including injected credentials.
- bb forwards the server's `gh` login to non-primary machines as `GH_TOKEN` by
  default. Prefer a fine-grained token scoped to the repositories you use
  (Settings → Environment variables).
- The token scope above is the minimum this plugin needs.

### Known limitations

- Idle detection counts thread activity and terminal input. A build or dev
  server running in a bb terminal without keystrokes can be paused after
  `idleMinutes`; raise it or set it to `0` for such work.
- A turn that hangs as "working" keeps its VM from being paused.
- A VM whose bb machine is gone (for example after the exe.dev token changed)
  is not deleted automatically; `ssh exe.dev ls` shows it.

## Development

    pnpm install
    pnpm check
    pnpm build
    bb plugin install . --yes

`pnpm run test:live` runs against real exe.dev (needs `EXE_TOKEN`; creates and
deletes one VM). `AGENTS.md` describes the architecture, invariants,
releasing, and how to follow bb upstream.

## License

MIT © Erik May. Parts of `providers/` and `server.ts` are adapted from bb's
Modal sandbox plugin (MIT, © 2026 Michael Yong). See [LICENSE](LICENSE).
