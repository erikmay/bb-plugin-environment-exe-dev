import path from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"
import { createFakePluginHost, experimental_scanPublicSdkOnly } from "@get-bb/plugin-sdk/testing"
import type { PluginMachineProviderProgress } from "@get-bb/plugin-sdk/machine-provider"
import { createExeDevBackend } from "../providers/exe-dev/backend.js"
import { registerSandboxBackend } from "../providers/register.js"

const packageRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

const report: PluginMachineProviderProgress = { step() {}, log() {} }

function setup() {
  const { bb, harness } = createFakePluginHost({ pluginId: "environment-exe-dev" })
  const backend = createExeDevBackend({
    currentSettings: async () => ({ ok: false, message: "Set apiToken in the plugin's settings." })
  })
  registerSandboxBackend(bb, backend, { now: () => 0, onConnected: async () => {} })
  return harness
}

describe("registerSandboxBackend", () => {
  it("registers an ephemeral machine provider with project and projectless environments", () => {
    const harness = setup()

    expect([...harness.registrations.machineProviders.values()]).toEqual([expect.objectContaining({ id: "exe-dev", ephemeral: true })])
    expect([...harness.registrations.environmentCompositions.values()]).toEqual([
      expect.objectContaining({ id: "exe-dev", machineProviderId: "exe-dev", environmentProviderId: "project-checkout" }),
      expect.objectContaining({
        id: "exe-dev-workspace",
        machineProviderId: "exe-dev",
        environmentProviderId: "personal-workspace"
      })
    ])
  })

  it("reports and logs a failed create, so bb plugin logs shows it", async () => {
    const harness = setup()
    const machine = harness.registrations.machineProviders.get("exe-dev")

    await expect(
      machine?.create({
        key: "thr_1",
        attempt: 1,
        inputs: null,
        report,
        signal: new AbortController().signal,
        checkpoint: async () => {}
      })
    ).resolves.toEqual({ status: "failed", message: "Set apiToken in the plugin's settings." })
    expect(harness.logEntries).toEqual([
      { level: "warn", message: "exe.dev create failed for key thr_1: Set apiToken in the plugin's settings." }
    ])
  })

  it("imports only public SDK surfaces", () => {
    const scan = experimental_scanPublicSdkOnly(packageRoot, {
      allow: [/^vite-plus$/, /^vitest(\/|$)/, /^@exedev\/sdk$/, /^@get-bb\/plugin-sdk\/machine-provider$/]
    })
    expect(scan.violations).toEqual([])
    expect(scan.privateDependencies).toEqual([])
  })
})
