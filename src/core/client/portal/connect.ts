/* The composition root of the pages (modularity analysis F1): the one place that knows which backends there are and
   picks the one a visit uses. Only the names of the backends are read up front (service/backends/names.ts); the
   backend picked is loaded when the page connects, so that a page loads no backend it does not use, and the stores
   (storage/index.ts) know none of them. It sits with the pages, so that the storage imports nothing of the
   service. */
import type { Backend } from '../../storage/backend';
import { BACKENDS, DEFAULT_BACKEND, type BackendName } from '../../service/backends/names';
import { visit } from '../../storage/local';
import { Storage } from '../../storage/index';
import { nth } from '../../platform/present';

/* Picks the backend this visit uses and connects to it. A page's address can ask for one with ?backend=…, and for a
   hosted service with ?service=wss://…; the choice is kept for the visit, so it holds from page to page. */
export async function connect(inPage?: BackendName): Promise<Storage> {
  const choice = chosen(inPage);
  /* what a backend loads before it answers, the page waits for before it shows itself (portal/boot.ts) */
  const root = typeof document === 'undefined' ? null : document.documentElement;
  root?.classList.add('loading');
  let backend: Backend;
  try {
    const { backendFor } = await import('../../service/backends');
    backend = await backendFor(choice, visit.get('service'));
  } catch (error) {
    root?.classList.remove('loading');
    throw error;
  }
  /* a worker that starts on the examples writes them before it answers the first call that needs them: the page
     waits for that too. The online version on a clone says where its clone stands on a page of its own. */
  const worker = backend as {
    clone?: { state: string };
    onClone?: (listener: (state: { state: string }) => void) => () => void;
  };
  if (backend.name !== 'clone' && worker.onClone && worker.clone?.state === 'preparing') {
    const stop = worker.onClone(state => {
      if (state.state === 'preparing') {
        return;
      }
      root?.classList.remove('loading');
      stop();
    });
  } else {
    root?.classList.remove('loading');
  }
  return new Storage(backend);
}

/** Whether this visit is the online version on a clone (etalii.adp spec 105), whose accounts are kept in this browser
    (amendment 1). */
export const visitsClone = (): boolean => chosen().split(':')[0] === 'clone';

/** Whether this visit's storage is served in the page, by its worker (etalii.adp spec 109): what it deletes is gone
    for good, as on a clone, since nothing outside the browser keeps it. */
export const servedInPage = (): boolean => !['workspace', 'admin', 'hosted'].includes(nth(chosen().split(':'), 0));

/** Where the commits of a repository with no remote stay, as the status bar's warning says it (etalii.adp spec 106,
    FR-010): on the computer the program runs on, on the server of a hosted service, or in this browser. */
export const commitsStay = (): string => {
  const name = chosen().split(':')[0];
  return name === 'workspace' || name === 'admin'
    ? 'on this computer'
    : name === 'hosted'
      ? 'on the server'
      : 'in this browser';
};

/* the backend this visit uses, taking in what the page's address asks for */
function chosen(inPage?: BackendName): string {
  const asked = typeof location === 'undefined' ? new URLSearchParams() : new URLSearchParams(location.search);
  const backend = asked.get('backend');
  const service = asked.get('service');
  if (backend !== null) {
    visit.set('backend', (BACKENDS as readonly string[]).includes(nth(backend.split(':'), 0)) ? backend : '');
  }
  if (service !== null) {
    visit.set('service', service);
  }
  /* a page says on its first element which storage it starts with, where that is not the one in the page: the program
     that serves a real workspace built its pages so */
  const own = typeof document === 'undefined' ? '' : (document.documentElement.dataset.storage ?? '');
  /* a page that has a storage in the page of its own, as the administration portal has its example, starts with that
     one wherever no program served it: the storage a visit asked for holds the example of the user portal */
  const visited = visit.get('backend');
  /* the online version on a clone has the administration portal in its worker too (etalii.adp spec 105, T028) */
  return inPage && !own
    ? inPage === 'administration' && visited.split(':')[0] === 'clone'
      ? 'clone:admin'
      : inPage
    : visited || own || DEFAULT_BACKEND;
}
