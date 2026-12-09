/* Picks the backend a visit uses. A backend that is code of its own has a folder here; those the worker serves
   (worker/) say only what the worker starts on and where its files are kept. What more than one of them uses is in
   common/; what is said around the examples is in examples/source/ and ../example/. Whatever is picked, the stores ask it the same calls;
   nothing else in the page knows which one it is. */
import type { Backend } from '../../storage/backend';
import { admin } from './admin';
import { hosted } from './hosted';
import { workspace } from './workspace';

/* whether the pages are the published showcase (build.mjs, PLICEA_PUBLISH=1; etalii.adp spec 105, FR-002): its pages
   start on a clone, and the backends that start from the example archive are not in them */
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
    /* nothing to start from: whatever is tried is made first, and kept in this browser, since it has to be there on
       the page that is gone to next */
    case 'empty':
      return (await import('./worker')).served('empty', 'nothing', 'database:plicea-empty');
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

/* The backends whose server is the worker (etalii.adp spec 109, contracts/backends.md): the program's own service on
   the example archive, each loaded only when a visit asks for it. What a name starts the worker on and where its
   files are kept is all a backend says. */
async function fromExamples(name: BackendName, how: string): Promise<Backend> {
  const { served } = await import('./worker');
  switch (name) {
    case 'browser':
      return served('browser', 'examples', 'database:plicea-examples');
    /* kept in this browser, as a project it makes is there on the page that is gone to next */
    case 'slow': {
      const { Slow } = await import('./slow');
      return new Slow(served('slow', 'examples', 'database:plicea-slow'), {
        delayMs: Number(how) || 700,
        offline: how === 'offline',
        refuseCommands: how === 'read-only',
      });
    }
    /* the administration portal of the showcase: the worker in the administration portal's mode, on the example data
       folder */
    case 'administration':
      return served('administration', 'examples', 'memory', 'admin');
    case 'loopback':
      return (await import('./loopback')).loopback();
    default:
      return served('memory', 'examples', 'memory');
  }
}
