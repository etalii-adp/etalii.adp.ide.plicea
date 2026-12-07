/* Picks the backend a visit uses. Every backend has a folder of its own here; what more than one of them uses is in
   common/, and the example data most of them start from is in _example/. Whatever is picked, the stores ask it the same
   calls; nothing else in the page knows which one it is. */
import type { Backend } from '../../storage/backend';
import { administration } from './administration';
import { exampleSeed as example } from './_example';
import { admin } from './admin';
import { browserBackend } from './browser';
import { carried } from './common/carried';
import { emptyBackend } from './empty';
import { hosted } from './hosted';
import { loopback } from './loopback';
import { memory } from './memory';
import { Slow } from './slow';
import { workspace } from './workspace';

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
export const DEFAULT_BACKEND: BackendName = 'memory';

/* the backend a choice names; what follows a colon in the choice says how a slow one behaves */
export async function backendFor(choice: string, service: string): Promise<Backend> {
  const [name, how = ''] = choice.split(':');
  switch (name as BackendName) {
    case 'browser':
      return browserBackend(await example());
    case 'loopback':
      return loopback(carried(await example()));
    case 'empty':
      return emptyBackend();
    case 'slow':
      return new Slow(memory(await example()), {
        delayMs: Number(how) || 700,
        offline: how === 'offline',
        refuseCommands: how === 'read-only',
      });
    case 'hosted':
      return hosted(service);
    case 'workspace':
      return workspace();
    case 'admin':
      return admin();
    /* the administration portal of the showcase: a world in the page that starts from the example data folder */
    case 'administration':
      return administration();
    /* the showcase on a real clone of Plicea's repository, in a worker of the page (etalii.adp spec 105): loaded only
       by a visit that asks for it */
    case 'clone':
      return (await import('./clone')).clone();
    default:
      return memory(await example());
  }
}
