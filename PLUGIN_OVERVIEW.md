Keep agents off your own computer: every thread gets a full Linux VM on exe.dev, with your project checked out or, for a thread without a project, a personal workspace. Idle VMs pause with their memory and disk kept, and your next message resumes them.

## What you get

- **exe.dev VM** in the new-thread environment picker, for a project or for "No project". From the CLI: `bb thread spawn --environment-provider exe-dev`, or `exe-dev-workspace` without a project. `bb machine create --provider exe-dev` makes a standalone machine.
- A pause after 15 idle minutes (configurable, or off). A VM whose agent is still working is never paused. Archiving the last thread on a VM deletes the VM.
- Settings for CPUs, memory, disk and image. The default image, exeuntu, ships Claude Code, Codex, git and build tools.

## How it works

The plugin creates the VM through the exe.dev API, installs Node.js 24 when the image lacks it, and lets bb install and enroll its daemon. Pause and resume use exe.dev's own pause and resume. The idle check runs on your bb server, so nothing pauses VMs while that server is asleep or stopped.

If your bb server is reachable only on your tailnet, add a Tailscale OAuth client in the settings. Each VM then joins as an ephemeral, tagged node with its own single-use, five-minute key, and leaves the tailnet before it is deleted.

## Requirements

- An exe.dev account on a plan that can create VMs, and a tag-scoped exe.dev API token.
- A route from the VM to your bb server: bb connect, or Tailscale (optional; needs a Tailscale account and an OAuth client).
- Agent logins on the VM, for example bb's Account Pooler or `CLAUDE_CODE_OAUTH_TOKEN` in Settings → Environment variables.
- bb 0.51 or later. The plugin uses bb's experimental machine provider API, so a bb update can require a plugin update.
