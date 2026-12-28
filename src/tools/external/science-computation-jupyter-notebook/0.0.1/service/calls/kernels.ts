/* The kernels a notebook runs with on a Jupyter server (etalii.adp spec 123, contracts/core-faces.md, "The kernel channel
   between page and service"): the ways this host offers, the kernels each finds, and a kernel started in the notebook's
   folder (FR-046), whose messages the service passes between the page and the kernel's channels. The page sends with a
   call and hears what the kernel says as the service pushes it, under the topic KERNEL_SAID. Only the page that started
   a kernel speaks with it: a guest of a collaboration is refused these calls, and sees what the host's run wrote
   (FR-050). */
import type { KernelSpec, Way } from '../../../../../libraries/library-jupyter/0.0.1/public';
import type { ToolServiceHost } from '../../../../../../core/platform/service/tool-service';
import { folderOf } from './calls';
import { ADDRESS, addressServer, jupyterHere, type JupyterServer, localServer } from './servers';
import { ignored } from '../../../../../../core/log';

/* the topics a kernel's messages are pushed under, with the kernel's id: one message, and the end of the kernel */
export const KERNEL_SAID = 'kernel';
export const KERNEL_ENDED = 'kernel-ended';

/* a kernel a server runs, as the service holds it */
export interface Held {
  readonly id: string;
  readonly server: JupyterServer;
  readonly send: (text: string) => void;
  readonly close: () => void;
}
const held = new Map<string, Held>();

/** The ways of running beyond the page that this host offers the item (FR-039, FR-048, FR-049): Jupyter on this
    computer where the program runs programs for its tools and finds Jupyter there. */
export async function waysOf(host: ToolServiceHost): Promise<Way[]> {
  const ways: Way[] = [];
  if (await localOffered(host)) {
    ways.push('local');
  }
  const address = await host.setting(ADDRESS);
  if (host.offered.network && typeof address === 'string' && address.trim()) {
    ways.push('address');
  }
  return ways;
}

/** Whether Jupyter on this computer could run the item's notebook: the program runs programs for its tools there, and
    the item is in a folder of it */
export const localPossible = (host: ToolServiceHost): boolean => host.offered.processes && !!host.where;

/* whether it can, and Jupyter is installed */
const localOffered = async (host: ToolServiceHost): Promise<boolean> => localPossible(host) && jupyterHere(host);

/** The server of a way. */
export function serverOf(host: ToolServiceHost, way: Way): Promise<JupyterServer> {
  if (way === 'local') {
    return localServer(host);
  }
  if (way === 'address') {
    return addressServer(host);
  }
  return Promise.reject(new Error('Python in the page runs in the page, not in the service.'));
}

/* what /api/kernelspecs answers */
interface Specs {
  readonly kernelspecs: Readonly<
    Record<
      string,
      { readonly name: string; readonly spec: { readonly display_name: string; readonly language: string } }
    >
  >;
}

/** The kernels a way finds, as the picker lists them. */
export async function specsOf(host: ToolServiceHost, way: Way): Promise<KernelSpec[]> {
  const server = await serverOf(host, way);
  const answered = await server.rest<Specs>('GET', '/api/kernelspecs');
  return Object.values(answered.kernelspecs).map(one => ({
    name: one.name,
    display: `${one.spec.display_name} (${way === 'local' ? 'on this computer' : server.said.replace(/^The Jupyter server at /, 'at ')})`,
    language: one.spec.language,
    way,
  }));
}

/* the folder of the notebook as the server finds it: from the root it serves, which for Jupyter on this computer is the
   folder of the project, or the folder a link leads to */
function folderFor(host: ToolServiceHost, way: Way): string {
  if (way !== 'local') {
    return '';
  }
  const folder = folderOf(host.address ?? '');
  const at = host.where?.at ?? '';
  return at && (folder === at || folder.startsWith(`${at}/`)) ? folder.slice(at.length).replace(/^\//, '') : folder;
}

/** Starts a kernel of a way in the notebook's folder, telling what it says and its end; answers its id. */
export async function started(
  host: ToolServiceHost,
  way: Way,
  name: string,
  told: { message: (text: string) => void; ended: (why: string) => void },
): Promise<Held> {
  const server = await serverOf(host, way);
  const kernel = await server.rest<{ id: string }>('POST', '/api/kernels', { name, path: folderFor(host, way) });
  const release = server.use();
  let open = true;
  const ended = (why: string): void => {
    if (open) {
      open = false;
      held.delete(kernel.id);
      release();
      told.ended(why);
    }
  };
  const channels = await server.channels(kernel.id, { message: told.message, closed: ended });
  const one: Held = {
    id: kernel.id,
    server,
    send: channels.send,
    close: () => {
      channels.close();
      ended('The kernel was shut down.');
    },
  };
  held.set(kernel.id, one);
  return one;
}

/** A kernel the service holds, by its id. */
export function heldKernel(id: string): Held {
  const one = held.get(id);
  if (!one) {
    throw new Error('That kernel is no longer running: run the cell again to start one.');
  }
  return one;
}

/** Asks the server of a kernel to interrupt, restart or end it. */
export async function asked(id: string, what: 'interrupt' | 'restart' | 'shutdown'): Promise<void> {
  const one = heldKernel(id);
  if (what === 'shutdown') {
    await one.server
      .rest('DELETE', `/api/kernels/${encodeURIComponent(id)}`)
      .catch(ignored('science-computation-jupyter-notebook/kernels'));
    one.close();
    return;
  }
  await one.server.rest('POST', `/api/kernels/${encodeURIComponent(id)}/${what}`);
}

/** Ends every kernel the service holds, as when the tool is unloaded. */
export function endAll(): void {
  for (const one of [...held.values()]) {
    void one.server
      .rest('DELETE', `/api/kernels/${encodeURIComponent(one.id)}`)
      .catch(ignored('science-computation-jupyter-notebook/kernels'));
    one.close();
  }
}
