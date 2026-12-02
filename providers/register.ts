import type { BbPluginApi, MachineBootstrapRequest } from "@get-bb/plugin-sdk";
import type { PluginMachineProviderResource } from "@get-bb/plugin-sdk/machine-provider";
import { errorMessage } from "../error-message.js";
import type { SandboxBackend } from "./sandbox-backend.js";

export function registerSandboxBackend<Resource extends PluginMachineProviderResource>(
  bb: BbPluginApi,
  backend: SandboxBackend<Resource>,
  options: {
    now: () => number;
    onConnected: (hostId: string) => Promise<void>;
  },
): void {
  const definition = backend.definition;

  async function bootstrap(request: MachineBootstrapRequest): Promise<{ hostId: string }> {
    const startedAt = options.now();
    const result = await bb.experimental_machines.bootstrap(request);
    request.report.log(
      `${definition.runtimeName} daemon connected in ${options.now() - startedAt} ms\n`,
    );
    return result;
  }

  // These operations report failure as a result rather than a throw, so bb
  // does not log them; log them so `bb plugin logs` shows every failure.
  function failed(operation: string, subject: string, error: unknown) {
    const message = errorMessage(error);
    bb.log.warn(`${definition.runtimeName} ${operation} failed for ${subject}: ${message}`);
    return { status: "failed" as const, message };
  }

  bb.experimental_environments.register({
    id: definition.id,
    displayName: definition.displayName,
    description: definition.environmentDescription,
    icon: definition.icon,
    machineProviderId: definition.id,
    environmentProviderId: "project-checkout",
  });

  if (definition.projectlessEnvironmentDescription !== undefined) {
    bb.experimental_environments.register({
      id: `${definition.id}-workspace`,
      displayName: definition.displayName,
      description: definition.projectlessEnvironmentDescription,
      icon: definition.icon,
      machineProviderId: definition.id,
      environmentProviderId: "personal-workspace",
    });
  }

  bb.experimental_machines.register({
    id: definition.id,
    displayName: definition.displayName,
    description: definition.description,
    icon: definition.icon,
    ephemeral: definition.ephemeral,
    availability() {
      return backend.availability();
    },
    async create(context) {
      try {
        const created = await backend.create(context);
        context.signal.throwIfAborted();
        const { hostId } = await bootstrap({
          key: context.key,
          executor: created.executor,
          report: context.report,
          signal: context.signal,
        });
        context.signal.throwIfAborted();
        await options.onConnected(hostId);
        return {
          status: "created",
          name: backend.displayName({ hostId, resource: created.resource }),
          resource: created.resource,
        };
      } catch (error) {
        context.signal.throwIfAborted();
        return failed("create", `key ${context.key}`, error);
      }
    },
    async reconcileCleanup(context) {
      try {
        await backend.reconcileCleanup(context);
        return { status: "removed" };
      } catch (error) {
        context.signal.throwIfAborted();
        return failed("cleanup", `key ${context.key}`, error);
      }
    },
    async suspend(context) {
      return {
        resource: await backend.suspend({
          ...context,
          resource: backend.parseResource(context.resource),
        }),
      };
    },
    async resume(context) {
      const resumed = await backend.resume({
        ...context,
        resource: backend.parseResource(context.resource),
      });
      try {
        await bootstrap({
          key: backend.allocationKey(resumed.resource),
          executor: resumed.executor,
          report: context.report,
          signal: context.signal,
        });
      } catch (error) {
        // bb keeps the machine suspended after a failed resume; pause the
        // compute again instead of leaving it running unnoticed.
        await backend
          .suspend({ ...context, signal: AbortSignal.timeout(120_000), resource: resumed.resource })
          .catch(() => {});
        throw error;
      }
      await options.onConnected(context.hostId);
      return { resource: resumed.resource };
    },
    async remove(context) {
      try {
        await backend.remove({
          ...context,
          resource: backend.parseResource(context.resource),
        });
        return { status: "removed" };
      } catch (error) {
        context.signal.throwIfAborted();
        return failed("remove", context.hostId, error);
      }
    },
  });
}
