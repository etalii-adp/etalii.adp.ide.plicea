/* The kernels a notebook can run with (etalii.adp spec 123, FR-039 to FR-041): Python in the page wherever Plicea runs,
   and, where the service offers them, Jupyter on this computer and the Jupyter server at the address in the settings,
   whose kernels the service starts and speaks with (service/calls/). The picker lists them by way; which one a notebook
   runs with is chosen as FR-040 says until the person chooses, and then kept for them (FR-041). */
import {
  PAGE_PYTHON,
  remoteKernel,
  type FilesOfFolder,
  type Kernel,
  type KernelSpec,
  type KernelWire,
  type Way,
  type WireMessage,
} from '../../../../../libraries/library-jupyter/0.0.1/public';
import { pageKernel } from '../../../../../libraries/library-jupyter/0.0.1/client/public';
import type { Item, ToolHost } from '../../../../../../core/client/portal/tool/kit';
import { kind } from '../../tool';

/* the kind the service pushes a kernel's messages under */
const TYPE = `adp/${kind.called}`;

/* the kernels of one way, or why it found none */
export interface Offered {
  readonly way: Way;
  readonly specs: readonly KernelSpec[];
  readonly failed?: string;
  /* what the person can do to have it, where it is not there, as Jupyter that is not installed */
  readonly missing?: string;
}

/** The kernels each way finds, Python in the page first. */
export async function offeredFor(host: ToolHost, item: Item): Promise<Offered[]> {
  const offered: Offered[] = [{ way: 'page', specs: [PAGE_PYTHON] }];
  if (host.service.forGuest) {
    return offered;
  }
  let ways: readonly Way[] = [];
  try {
    const answered = await host.service.call<{ ways: Way[]; missing?: string }>(item, 'ways');
    ways = answered.ways;
    if (answered.missing) {
      offered.push({ way: 'local', specs: [], missing: answered.missing });
    }
  } catch {
    return offered;
  }
  for (const way of ways) {
    try {
      const { specs } = await host.service.call<{ specs: KernelSpec[] }>(item, 'kernelspecs', { way });
      offered.push({ way, specs });
    } catch (error) {
      offered.push({ way, specs: [], failed: error instanceof Error ? error.message : String(error) });
    }
  }
  return offered;
}

/** The kernel a notebook runs with until the person chooses (FR-040): Jupyter on this computer with the kernel the
    notebook names, where this host offers it; else Python in the page for a notebook of Python; else none. Jupyter on
    this computer is not started to find out: a kernel it does not have is said when the notebook runs. */
export async function defaultFor(
  host: ToolHost,
  item: Item,
  named: { readonly name: string; readonly display: string; readonly language: string } | undefined,
): Promise<KernelSpec | undefined> {
  let ways: readonly Way[] = [];
  if (!host.service.forGuest) {
    ways = await host.service
      .call<{ ways: Way[] }>(item, 'ways')
      .then(answered => answered.ways)
      .catch(() => []);
  }
  if (named && ways.includes('local')) {
    return { name: named.name, display: `${named.display} (on this computer)`, language: named.language, way: 'local' };
  }
  return !named || named.language === 'python' ? PAGE_PYTHON : undefined;
}

/** The kernel this person chose for the notebook, where they chose one. */
export async function chosenFor(host: ToolHost, item: Item): Promise<KernelSpec | undefined> {
  if (host.service.forGuest) {
    return undefined;
  }
  try {
    return (await host.service.call<{ spec: KernelSpec | null }>(item, 'chosen')).spec ?? undefined;
  } catch {
    return undefined;
  }
}

/** Keeps the kernel chosen for the notebook, for this person. */
export function keepChoice(host: ToolHost, item: Item, spec: KernelSpec): Promise<unknown> {
  return host.service.call(item, 'choose', { spec });
}

/** Starts a kernel: Python in the page here, any other through the service, which holds its channels. */
export async function startKernel(
  host: ToolHost,
  item: Item,
  spec: KernelSpec,
  notebook: () => Promise<{ readonly folder: string; readonly files: FilesOfFolder }>,
): Promise<Kernel> {
  if (spec.way === 'page') {
    return pageKernel(await notebook());
  }
  const { kernel } = await host.service.call<{ kernel: string }>(item, 'start', { way: spec.way, name: spec.name });
  const call = (name: string): Promise<void> => host.service.call(item, name, { kernel }).then(() => undefined);
  const wire: KernelWire = {
    send: message => host.service.call(item, 'send', { kernel, message }).then(() => undefined),
    heard: message =>
      host.service.on(TYPE, 'kernel', body => {
        const said = body as { kernel: string; message: WireMessage };
        if (said.kernel === kernel) {
          message(said.message);
        }
      }),
    ended: gone =>
      host.service.on(TYPE, 'kernel-ended', body => {
        const said = body as { kernel: string; why: string };
        if (said.kernel === kernel) {
          gone(said.why);
        }
      }),
    interrupt: () => call('interrupt'),
    restart: () => call('restart'),
    shutdown: () => call('shutdown'),
  };
  return remoteKernel(spec, wire);
}
