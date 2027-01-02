/* The worker of the online version (etalii.adp spec 105, T019, research R2, R7): one for every tab of the site where the
   browser has SharedWorker, else one per tab of which the tabs elect one (src/core/service/backends/worker/tabs.ts). It keeps
   the clone in the browser's database, runs the program's own service on it with git in the browser, and serves every
   page that connects. The page that starts it names, in the worker's address, the version it was published from
   (`commit`) and the relay to GitHub (`relay`). Built by build.mjs with Node's modules replaced by shims/; no page
   imports it. */
import { takeSent, toolsGiven } from './tools-given';
import '../../service/workspace/git-host';
import { FIRST_WINDOW } from '../../service/example/gen/window';
import { otherProjects } from '../../service/example/others';
import http from 'isomorphic-git/http/web';
import { useCredentials } from '../../git/program/run';
import { useGit } from '../../git/port';
import { checked } from '../../git/program/answers';
import { browserTokens, Credentials } from '../../git/browser/credentials';
import { listed } from '../../service/example/gen/projects';
import { parts } from '../../service/example/gen/parts';
import { exampleAgent } from '../../service/workspace/example/agent';
import { exampleEnvironment } from '../../service/workspace/example/environment';
import { browserFs } from './fs';
import { memoryFs } from './memory-fs';
import { fetched } from './examples-start';
import { browserGit } from '../../git/browser';
import { VISITOR } from './published';
import { examplesInFolder, useExamples } from '../../service/workspace/examples';
import { online } from './online-class';
import type { Start } from './online';
import { useFs, written } from './shims/current';
import { offerToolCalls } from '../../service/workspace/tools/tool-calls';
import { offerToolWorkers } from '../../service/workspace/tools/tool-workers';
import { readyToCheck } from '../../service/workspace/checks/ask-check';
import { lender } from '../../service/backends/worker/lent';
import { nth, present } from '../../platform/present';
import { webIo } from './web-io';
import { ignored, log } from '../../log';
import { NOT_STARTED, type CloneState } from '../../service/backends/worker/port-socket';

/* The online version's service runs in the browser: its tools' calls run no command, reach no network of their own accord
   and read no secret. A tool whose person enters the address it calls reaches it as a page does (web-io.ts). */
offerToolCalls({ processes: false, network: false, ownComputer: false, online: true }, webIo);
/* and the work they do beside it runs in workers its pages lend, from the packages the site serves beside the worker's
   folder (tools-given.ts) */
const borrows = lender(new URL('../', self.location.href).href);
offerToolWorkers(borrows.start);
void toolsGiven.then(readyToCheck);

/** The repository the online version is a clone of. */
export const ADDRESS = 'https://github.com/etalii-adp/etalii.adp.ide.plicea.git';
const PATH = '/etalii-adp/etalii.adp.ide.plicea.git';
/** Who the examples are opened as, and who their commits are by: the person of the example workspace. */
export const EXAMPLE_PERSON = listed.person;

const given = new URL(self.location.href).searchParams;
const relay = (given.get('relay') ?? '').replace(/(?<!\/)\/+$/, '');
/* What this worker starts on and where it keeps its files, as the page that started it names them in its address
   (etalii.adp spec 109, data-model.md): `start` is `published` (a clone of Plicea's repository through the relay),
   `examples` (the example archive) or `nothing`; `keep` is `database:<name>` (the browser's database of that name) or
   `memory`. A page of the published online version names neither, and gets the clone in `plicea-showcase`. */
const start: Start =
  (['published', 'examples', 'nothing'] as const).find(one => one === given.get('start')) ?? 'published';
const keep = given.get('keep') ?? 'database:plicea-showcase';
const database = keep.startsWith('database:') ? keep.slice('database:'.length) || 'plicea-showcase' : '';
/* whether something was written since the browser's database last kept it all: an answer waits until it has (the
   worker may be gone a moment after the page that asked went elsewhere) */
let unkept = false;
/* the pages of this worker are told while it works on its files, also after it answered: a page that is read by a
   test says so at its root (data-storage-working) */
const pages = new Set<MessagePort>();
let works = false;
const working = (now: boolean): void => {
  works = now;
  for (const page of pages) {
    page.postMessage({ working: now });
  }
};
const fs = database
  ? browserFs(database, {
      written: (path, gone) => {
        unkept = true;
        written(path, gone);
      },
      working,
    })
  : memoryFs(written, working);
/* the keeping that is under way: an answer that comes while it is waits for it as well, though nothing was written
   since; where it fails, the answer it was begun for says so, and no later one */
let keeping: Promise<unknown> = Promise.resolve();
const kept = async (): Promise<void> => {
  if (!unkept) {
    await keeping;
    return;
  }
  unkept = false;
  const flushed = keeping.then(() => fs.promises.flush());
  keeping = flushed.catch(ignored('worker/main'));
  await flushed;
};
useFs(fs);
/* the New Project wizard's examples are the ones of the repository this worker has */
useExamples(examplesInFolder('/plicea/examples'));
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
  identity: start === 'published' ? VISITOR : EXAMPLE_PERSON,
});
/* asked as the program asks git: what a question takes is checked first */
useGit(checked(browser));

const made = () =>
  online({
    fs,
    http,
    address: ADDRESS,
    through: relay + PATH,
    dir: '/plicea',
    only: 'examples',
    settings: '/settings',
    opens: 'examples/atlas-platform',
    examples: [
      'examples/smart-charging-strategy',
      'examples/field-service-app',
      'examples/the-ai-wave',
      'examples/ai-act-check',
      'examples/one-ocean',
      'examples/future-generations',
      'examples/litter-in-deventer',
      'examples/shared-wheels',
      'examples/still-stuck',
      'examples/everyone-is-right',
      'examples/one-substation',
      'examples/the-red-curtain',
      'examples/do-not-touch',
      'examples/just-one-wall',
      'examples/busy-doing-nothing',
      'examples/the-missing-tool',
      'examples/look-again',
      'examples/repair-cafe',
      'examples/turn-it-down',
      'examples/where-was-it',
      'examples/not-the-phone',
      'examples/four-years-left',
      'examples/who-lights-the-fuse',
      'examples/partner-or-parasite',
      'examples/best-year-ever',
      'examples/laugh-then-think',
      'examples/one-small-box',
      'examples/walls-that-talk',
      'examples/why-so-late',
      'examples/which-new-year',
      'examples/can-we-still-code',
      'examples/why-still-meat',
      'examples/who-is-mia',
      'examples/i-earned-this-face',
    ],
    commit: given.get('commit') ?? '',
    kept,
    lender: borrows,
    /* the administration portal's page is a folder beside the user portal's, as the program serves them */
    userPortal: '../',
    forgetTokens: () => credentials.forgetAll(),
    start,
    /* the examples, and a workspace without a project, are opened as the examples' person with nobody signing in */
    /* a page that names its person, as the guest of a shared view does, is opened as that one */
    ...(start === 'published'
      ? {}
      : {
          person: given.get('person')
            ? {
                ...EXAMPLE_PERSON,
                name: present(given.get('person'), "given.get('person')"),
                email: 'guest@plicea.invalid',
              }
            : EXAMPLE_PERSON,
          passwordCost: 1024,
        }),
    ...(start === 'examples'
      ? {
          archive: () => fetched(new URL('../examples.bin', self.location.href).href),
          beside: ['/remotes'],
          parts: {
            environment: exampleEnvironment(parts),
            agent: exampleAgent(parts),
            ownTools: true,
            firstWindow: FIRST_WINDOW,
            others: otherProjects(),
          },
        }
      : start === 'nothing'
        ? /* the example agent answers from whatever is made there; a guest of a shared view, who names its person, works on
             each document in its own tool, whichever way the host's project opens it */
          { parts: { agent: exampleAgent(parts), ...(given.get('person') ? { ownTools: true } : {}) } }
        : {}),
  });

/* A SharedWorker serves every tab of the site. Where the browser has none, each tab has a worker of its own. Either way
   only the one that holds the lock runs the program on the browser's database, so that two never write over each
   other: a later tab's worker, and the SharedWorker a page that moved on starts while the one before it is still
   ending, waits for it (research R7). */
const scope = self as {
  onconnect?: (event: MessageEvent) => void;
  onmessage?: (event: MessageEvent) => void;
};
const waiting: MessagePort[] = [];
let serve: (control: MessagePort) => void = control => void waiting.push(control);
const page = (control: MessagePort): void => {
  pages.add(control);
  if (works) {
    control.postMessage({ working: true });
  }
  serve(control);
};
if ('onconnect' in self) {
  scope.onconnect = event => {
    page(nth(event.ports, 0));
  };
} else {
  scope.onmessage = event => {
    const data: unknown = event.data;
    if (data && typeof data === 'object' && 'control' in data) {
      const control = data.control as MessagePort;
      if ('tools' in data) {
        /* the tools of the host come before anything reads what tools there are */
        void takeSent(data.tools as Parameters<typeof takeSent>[0]).then(
          () => {
            page(control);
          },
          (error: unknown) => {
            log.error('worker', 'The tools of the host could not be loaded', error);
            control.postMessage({ state: 'failed', reason: NOT_STARTED, gone: true } satisfies CloneState);
          },
        );
        return;
      }
      page(control);
    }
  };
}
/* Without its tools this worker serves nobody: it says so to every page, which would wait for it for good, and ends, so
   that the page that loads again starts another one. */
toolsGiven.catch((error: unknown) => {
  log.error('worker', 'The tools could not be loaded', error);
  for (const control of pages) {
    control.postMessage({ state: 'failed', reason: NOT_STARTED, gone: true } satisfies CloneState);
  }
  self.close();
});
/* A worker of another published version, which a page of it started while a page of this one is still open, waits
   for the lock and says so: the one that holds it hands over, tells its pages to load again (which brings them the
   newest version), and ends. Without this a page of a newer version waited for good, and said the storage does not
   answer. */
const mine = given.get('commit') ?? '';
const RETIRE_WITHIN = 3000;
const versions = new BroadcastChannel(database || 'plicea-memory');
let holds = false;
const beaten = new Set<string>();
versions.onmessage = (event: MessageEvent) => {
  const said = event.data as { retired?: unknown; for?: unknown } | null;
  if (typeof said?.retired === 'string' && said.for === mine) {
    beaten.add(said.retired);
  }
};
const asking = setInterval(() => {
  versions.postMessage({ waiting: mine });
}, 1000);
versions.postMessage({ waiting: mine });
/* a worker that keeps its files in memory is one page's own: nobody else writes there, and it serves at once */
/* the pages are served once the sets of the tools are given: the user portal's come from their packages */
if (!database) {
  clearInterval(asking);
  versions.close();
  void toolsGiven.then(() => {
    const shown = made();
    serve = control => {
      shown.serve(control);
    };
    for (const control of waiting.splice(0)) {
      serve(control);
    }
  });
} else {
  void navigator.locks.request(database, async () => {
    await toolsGiven;
    return new Promise<void>(release => {
      clearInterval(asking);
      holds = true;
      const shown = made();
      serve = control => {
        shown.serve(control);
      };
      for (const control of waiting.splice(0)) {
        serve(control);
      }
      versions.onmessage = (event: MessageEvent) => {
        const said = event.data as { waiting?: unknown; retired?: unknown; for?: unknown } | null;
        /* a version that handed over to this one does not take it back: its pages load the newest version */
        if (typeof said?.retired === 'string' && said.for === mine) {
          beaten.add(said.retired);
        }
        const other = said?.waiting;
        if (!holds || typeof other !== 'string' || other === mine || beaten.has(other)) {
          return;
        }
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
    });
  });
}
