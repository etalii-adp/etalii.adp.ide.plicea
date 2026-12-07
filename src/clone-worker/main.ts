/* The worker of the showcase (etalii.adp spec 105, T019, research R2, R7): one for every tab of the site where the
   browser has SharedWorker, else one per tab of which the tabs elect one (src/storage/backends/clone/tabs.ts). It keeps
   the clone in the browser's database, runs the program's own service on it with git in the browser, and serves every
   page that connects. The page that starts it names, in the worker's address, the version it was published from
   (`commit`) and the relay to GitHub (`relay`). Built by build.mjs with Node's modules replaced by shims/; no page
   imports it. */
import http from 'isomorphic-git/http/web';
import { useGitRunner } from '../../workspace/git/run';
import { browserFs } from './fs';
import { browserRunner } from './runner';
import { showcase } from './showcase';
import { useFs, written } from './shims/current';

/** The repository the showcase is a clone of. */
export const ADDRESS = 'https://github.com/etalii-adp/etalii.adp.ide.plicea.git';
const PATH = '/etalii-adp/etalii.adp.ide.plicea.git';

const given = new URL(self.location.href).searchParams;
const relay = (given.get('relay') ?? '').replace(/\/+$/, '');
const fs = browserFs('plicea-showcase', { written });
useFs(fs);
const run = browserRunner({ fs, http, address: ADDRESS, through: relay + PATH });
useGitRunner(run);

const made = () =>
  showcase({
    fs,
    http,
    address: ADDRESS,
    through: relay + PATH,
    run,
    dir: '/plicea',
    settings: '/settings',
    opens: 'examples/atlas-platform',
    commit: given.get('commit') ?? '',
  });

/* A SharedWorker serves every tab of the site. Where the browser has none, each tab has a worker of its own, and only
   the one that holds the lock runs the program on the browser's database, so that two never write over each other; a
   later tab waits for it (research R7). */
const scope = self as unknown as {
  onconnect?: (event: MessageEvent) => void;
  onmessage?: (event: MessageEvent) => void;
};
if ('onconnect' in self) {
  const shown = made();
  scope.onconnect = event => shown.serve(event.ports[0]);
} else {
  const waiting: MessagePort[] = [];
  let serve = (control: MessagePort) => void waiting.push(control);
  scope.onmessage = event => {
    if (event.data && typeof event.data === 'object' && 'control' in event.data)
      serve(event.data.control as MessagePort);
  };
  void navigator.locks.request(
    'plicea-showcase',
    () =>
      new Promise<void>(() => {
        const shown = made();
        serve = control => shown.serve(control);
        for (const control of waiting.splice(0)) serve(control);
      }),
  );
}
