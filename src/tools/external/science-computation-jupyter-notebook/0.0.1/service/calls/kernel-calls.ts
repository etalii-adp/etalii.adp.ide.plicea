/* What the notebook's page asks its service of the kernels beyond the page (etalii.adp spec 123, contracts/core-faces.md):
   the ways offered, the kernels found, starting one, sending it a message, interrupting, restarting and ending it,
   and the kernel this person chose for the notebook (FR-041), kept for them by the program and never in the notebook.
   No call is looked at by a guest of a collaboration, who runs nothing (FR-050). */
import type { KernelSpec, Way } from '../../../../../libraries/library-jupyter/0.0.1/public';
import type { ToolCall } from '../../../../../../core/platform/service/tool-call';
import type { AgentParameters } from '../../../../../../core/platform/service/agent';
import { asked, heldKernel, KERNEL_ENDED, KERNEL_SAID, localPossible, specsOf, started, waysOf } from './kernels';
import { NOT_INSTALLED } from './servers';

const WAY = {
  type: 'string',
  description: 'How the notebook runs: Jupyter on this computer, or the Jupyter server at the address in the settings.',
  enum: ['local', 'address'],
} as const;
const KERNEL: AgentParameters = {
  type: 'object',
  properties: { kernel: { type: 'string', description: 'The kernel, by the id its start answered.', minLength: 1 } },
  required: ['kernel'],
};

/* the ways, and what to do where Jupyter on this computer could run it but is not installed */
const ways: ToolCall<Record<string, never>, { ways: Way[]; missing?: string }> = {
  title: 'The ways a notebook runs here',
  arguments: { type: 'object', properties: {} },
  async run(_, host) {
    const found = await waysOf(host);
    return localPossible(host) && !found.includes('local') ? { ways: found, missing: NOT_INSTALLED } : { ways: found };
  },
};

const kernelspecs: ToolCall<{ way: Way }, { specs: KernelSpec[] }> = {
  title: 'The kernels a way finds',
  arguments: { type: 'object', properties: { way: WAY }, required: ['way'] },
  run: async ({ way }, host) => ({ specs: await specsOf(host, way) }),
};

const start: ToolCall<{ way: Way; name: string }, { kernel: string }> = {
  title: 'A kernel started',
  arguments: {
    type: 'object',
    properties: {
      way: WAY,
      name: { type: 'string', description: 'The kernel, by its name in the kernels found.', minLength: 1 },
    },
    required: ['way', 'name'],
  },
  async run({ way, name }, host) {
    let id = '';
    const kernel = await started(host, way, name, {
      message: text => {
        host.push(KERNEL_SAID, { kernel: id, message: JSON.parse(text) as unknown });
      },
      ended: why => {
        host.push(KERNEL_ENDED, { kernel: id, why });
      },
    });
    id = kernel.id;
    return { kernel: id };
  },
};

const send: ToolCall<{ kernel: string; message: Readonly<Record<string, unknown>> }, { sent: true }> = {
  title: 'A message sent to a kernel',
  arguments: {
    type: 'object',
    properties: {
      kernel: { type: 'string', description: 'The kernel, by the id its start answered.', minLength: 1 },
      message: { type: 'object', description: 'The message of the Jupyter messaging protocol, with its channel.' },
    },
    required: ['kernel', 'message'],
  },
  run({ kernel, message }) {
    heldKernel(kernel).send(JSON.stringify(message));
    return { sent: true };
  },
};

const told = (
  what: 'interrupt' | 'restart' | 'shutdown',
  title: string,
): ToolCall<{ kernel: string }, { done: true }> => ({
  title,
  arguments: KERNEL,
  async run({ kernel }) {
    await asked(kernel, what);
    return { done: true };
  },
});

/* the name the choice of a notebook's kernel is kept under for the person, by the item */
const choiceOf = (item: string): string => `kernels/${item}.json`;

const chosen: ToolCall<Record<string, never>, { spec: KernelSpec | null }> = {
  title: 'The kernel chosen for the notebook',
  arguments: { type: 'object', properties: {} },
  async run(_, host) {
    const kept = await host.kept(choiceOf(host.item));
    try {
      return { spec: kept ? (JSON.parse(kept) as KernelSpec) : null };
    } catch {
      return { spec: null };
    }
  },
};

const choose: ToolCall<{ spec: KernelSpec }, { kept: true }> = {
  title: 'The kernel chosen for the notebook, kept',
  arguments: {
    type: 'object',
    properties: {
      spec: {
        type: 'object',
        description: 'The kernel chosen.',
        properties: {
          name: { type: 'string', minLength: 1 },
          display: { type: 'string' },
          language: { type: 'string' },
          way: { type: 'string', enum: ['page', 'local', 'address'] },
        },
        required: ['name', 'display', 'language', 'way'],
      },
    },
    required: ['spec'],
  },
  async run({ spec }, host) {
    const { name, display, language, way } = spec;
    await host.keep(choiceOf(host.item), JSON.stringify({ name, display, language, way }));
    return { kept: true };
  },
};

export const kernelCalls = {
  ways,
  kernelspecs,
  start,
  send,
  interrupt: told('interrupt', 'A kernel interrupted'),
  restart: told('restart', 'A kernel restarted'),
  shutdown: told('shutdown', 'A kernel shut down'),
  chosen,
  choose,
};
