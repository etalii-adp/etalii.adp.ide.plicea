/* The worker of the showcase (etalii.adp spec 105, T019, research R2, R7): one for every tab of the site where the
   browser has SharedWorker, else one per tab of which the tabs elect one (src/service/backends/worker/tabs.ts). It keeps
   the clone in the browser's database, runs the program's own service on it with git in the browser, and serves every
   page that connects. The page that starts it names, in the worker's address, the version it was published from
   (`commit`) and the relay to GitHub (`relay`). Built by build.mjs with Node's modules replaced by shims/; no page
   imports it. */
import http from 'isomorphic-git/http/web';
import { useCredentials } from '../../git/program/run';
import { useGit } from '../../git/port';
import { checked } from '../../git/program/answers';
import { browserTokens, Credentials } from '../../git/browser/credentials';
import { browserFs } from './fs';
import { browserGit } from '../../git/browser';
import { VISITOR } from './published';
import { showcase } from './showcase';
import { useFs, written } from './shims/current';

/** The repository the showcase is a clone of. */
export const ADDRESS = 'https://github.com/etalii-adp/etalii.adp.ide.plicea.git';
const PATH = '/etalii-adp/etalii.adp.ide.plicea.git';

const given = new URL(self.location.href).searchParams;
const relay = (given.get('relay') ?? '').replace(/\/+$/, '');
/* whether something was written since the browser's database last kept it all: an answer waits until it has (the
   worker may be gone a moment after the page that asked went elsewhere) */
let unkept = false;
const fs = browserFs('plicea-showcase', {
  written: (path, gone) => {
    unkept = true;
    written(path, gone);
  },
});
const kept = async (): Promise<void> => {
  if (!unkept) return;
  unkept = false;
  await fs.promises.flush();
};
useFs(fs);
/* the tokens a visitor pushes their own repositories with (spec 106): remembered only where they ask */
const credentials = new Credentials(browserTokens());
useCredentials(credentials);
const browser = browserGit({
  fs,
  http,
  address: ADDRESS,
  through: relay + PATH,
  relay,
  credentials,
  identity: VISITOR,
});
/* asked as the program asks git: what a question takes is checked first */
useGit(checked(browser));

const made = () =>
  showcase({
    fs,
    http,
    address: ADDRESS,
    through: relay + PATH,
    git: browser,
    dir: '/plicea',
    settings: '/settings',
    opens: 'examples/atlas-platform',
    examples: ['examples/smart-charging-strategy'],
    commit: given.get('commit') ?? '',
    kept,
    /* the administration portal's page is a folder beside the user portal's, as the program serves them */
    userPortal: '../',
    forgetTokens: () => credentials.forgetAll(),
  });

/* A SharedWorker serves every tab of the site. Where the browser has none, each tab has a worker of its own. Either way
   only the one that holds the lock runs the program on the browser's database, so that two never write over each
   other: a later tab's worker, and the SharedWorker a page that moved on starts while the one before it is still
   ending, waits for it (research R7). */
const scope = self as unknown as {
  onconnect?: (event: MessageEvent) => void;
  onmessage?: (event: MessageEvent) => void;
};
const waiting: MessagePort[] = [];
let serve: (control: MessagePort) => void = control => void waiting.push(control);
if ('onconnect' in self) scope.onconnect = event => serve(event.ports[0]);
else
  scope.onmessage = event => {
    if (event.data && typeof event.data === 'object' && 'control' in event.data)
      serve(event.data.control as MessagePort);
  };
/* A worker of another published version, which a page of it started while a page of this one is still open, waits
   for the lock and says so: the one that holds it hands over, tells its pages to load again (which brings them the
   newest version), and ends. Without this a page of a newer version waited for good, and said the storage does not
   answer. */
const mine = given.get('commit') ?? '';
const RETIRE_WITHIN = 3000;
const versions = new BroadcastChannel('plicea-showcase');
let holds = false;
const beaten = new Set<string>();
versions.onmessage = (event: MessageEvent) => {
  const said = event.data as { retired?: unknown; for?: unknown } | null;
  if (typeof said?.retired === 'string' && said.for === mine) beaten.add(said.retired);
};
const asking = setInterval(() => versions.postMessage({ waiting: mine }), 1000);
versions.postMessage({ waiting: mine });
void navigator.locks.request(
  'plicea-showcase',
  () =>
    new Promise<void>(release => {
      clearInterval(asking);
      holds = true;
      const shown = made();
      serve = control => shown.serve(control);
      for (const control of waiting.splice(0)) serve(control);
      versions.onmessage = (event: MessageEvent) => {
        const said = event.data as { waiting?: unknown; retired?: unknown; for?: unknown } | null;
        /* a version that handed over to this one does not take it back: its pages load the newest version */
        if (typeof said?.retired === 'string' && said.for === mine) beaten.add(said.retired);
        const other = said?.waiting;
        if (!holds || typeof other !== 'string' || other === mine || beaten.has(other)) return;
        holds = false;
        versions.postMessage({ retired: mine, for: other });
        /* what is still being made or kept may never end (a clone half fetched, a program still starting): the lock
           goes after a few seconds whatever it does, or the newer version waits for good */
        void Promise.race([shown.retire(), new Promise(after => setTimeout(after, RETIRE_WITHIN))]).finally(() => {
          versions.close();
          release();
          self.close();
        });
      };
    }),
);
