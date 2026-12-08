/* Picks the backend a visit uses. Every backend has a folder of its own here; what more than one of them uses is in
   common/, and the example data most of them start from is in _example/. Whatever is picked, the stores ask it the same
   calls; nothing else in the page knows which one it is. */
import type { Backend } from '../../storage/backend';
import { admin } from './admin';
import { emptyBackend } from './empty';
import { hosted } from './hosted';
import { workspace } from './workspace';

/* whether the pages are the published showcase (build.mjs, PLICEA_PUBLISH=1; etalii.adp spec 105, FR-002): its pages
   start on a clone, and the backends that start from the examples bundled in the page are not in them */
declare const PLICEA_PUBLISH: boolean | undefined;
/* the backends by the name a visit asks for them with: ?backend=memory, browser, loopback, empty, slow, hosted,
   workspace, admin, administration or clone. slow takes what it does after a colon: slow:1500 for the delay, slow:offline, slow:read-only. workspace is
   what a page starts with that the program on a person's computer served, admin what a page of its administration
   portal starts with, and administration what the administration portal of the showcase starts with: the example
   data folder, in the page. */
export const BACKENDS = [
  'memory',
  'browser',
  'loopback',
  'empty',
  'slow',
  'hosted',
  'workspace',
  'admin',
  'administration',
  'clone',
] as const;
export type BackendName = (typeof BACKENDS)[number];
/* the backends that no visit asks for, which a page makes itself: guest, the drawing a collaboration shares, made by
   the shared view from what the host sends (spec 102) */
export const MADE_BY_PAGES = ['guest'] as const;
export const DEFAULT_BACKEND: BackendName =
  typeof PLICEA_PUBLISH !== 'undefined' && PLICEA_PUBLISH ? 'clone' : 'memory';

/* the backend a choice names; what follows a colon in the choice says how a slow one behaves */
export async function backendFor(choice: string, service: string): Promise<Backend> {
  const [name, how = ''] = choice.split(':');
  switch (name as BackendName) {
    case 'empty':
      return emptyBackend();
    case 'hosted':
      return hosted(service);
    case 'workspace':
      return workspace();
    case 'admin':
      return admin();
    /* the showcase on a real clone of Plicea's repository, in a worker of the page (etalii.adp spec 105): loaded only
       by a visit that asks for it */
    case 'clone':
      return (await import('./worker')).clone(how === 'admin' ? 'admin' : 'user');
    default:
    /* the others start from the examples, below */
  }
  /* the published showcase has no backend that starts from bundled examples: whatever else is asked is the clone. The
     test names what the build writes in, so that the build leaves the others out of the code (build.mjs) */
  return typeof PLICEA_PUBLISH !== 'undefined' && PLICEA_PUBLISH
    ? (await import('./worker')).clone(name === 'administration' ? 'admin' : 'user')
    : fromExamples(name as BackendName, how);
}

/* the backends that start from the examples bundled in the page, each loaded only when a visit asks for it */
async function fromExamples(name: BackendName, how: string): Promise<Backend> {
  const { exampleSeed: example } = await import('./_example');
  switch (name) {
    case 'browser':
      return (await import('./browser')).browserBackend(await example());
    case 'loopback': {
      const [{ loopback }, { carried }] = await Promise.all([import('./loopback'), import('./common/carried')]);
      return loopback(carried(await example()));
    }
    case 'slow': {
      const [{ Slow }, { memory }] = await Promise.all([import('./slow'), import('./memory')]);
      return new Slow(memory(await example()), {
        delayMs: Number(how) || 700,
        offline: how === 'offline',
        refuseCommands: how === 'read-only',
      });
    }
    /* the administration portal of the showcase: a world in the page that starts from the example data folder */
    case 'administration':
      return (await import('./administration')).administration();
    default:
      return (await import('./memory')).memory(await example());
  }
}
