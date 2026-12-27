/* playwright while the coverage of the tests is measured (hooks.mjs): every page a test opens is measured from before
   it loads anything, with the workers it starts, and what ran in it is written before it closes, in the form Node
   writes what ran in a process (NODE_V8_COVERAGE). */
import * as playwright from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';

export * from 'playwright';

const out = process.env.NODE_V8_COVERAGE;
const COVERAGE = { callCount: true, detailed: true };
/* A worker ends with its page, or when the page goes elsewhere, and says nothing any more then: what ran in it is
   taken before a test sends the page elsewhere, and this often while it lives, in milliseconds. It answers nothing
   while it is asked, so it is not asked often. */
const WORKER_EVERY = 10_000;
/* A shared worker that ended with its last page and starts again for the next one is the same one to the browser, which
   holds it before its first line for whoever measured it and says nothing of that: so it is let go this often. */
const SHARED_EVERY = 100;

const write = scripts => {
  const result = scripts.filter(one => /^(https?|file):/.test(one.url));
  if (!result.length) {
    return;
  }
  mkdirSync(out, { recursive: true });
  writeFileSync(join(out, `coverage-page-${randomUUID()}.json`), JSON.stringify({ result }));
};
/* a page that is gone answers nothing, and what ran in it is lost */
const quietly = promise => promise.catch(() => undefined);
/* and neither does what hangs, or a worker that ended: it is waited for this long, in milliseconds */
const PAGE_WITHIN = 20_000;
const WORKER_WITHIN = 5000;
const within = (limit, promise) => {
  let timer;
  const late = new Promise(done => (timer = setTimeout(done, limit)));
  return Promise.race([promise, late]).finally(() => {
    clearTimeout(timer);
  });
};

/* Measures workers as cdp hears of them: the workers of a page from a session of the page, each from before its first
   line, and the workers pages share from one of the browser (shared), each from when it is there. Gives what takes
   what ran in them so far, and what lets go of them, of one context of the browser where it is named. */
async function measureWorkers(cdp, { shared = false } = {}) {
  const asked = new Map();
  const workers = new Map();
  let last = 0;
  const ask = async (sessionId, method, params = {}) => {
    const id = ++last;
    const answered = new Promise(done => asked.set(id, { sessionId, done }));
    await cdp.send('Target.sendMessageToTarget', { sessionId, message: JSON.stringify({ id, method, params }) });
    return answered;
  };
  const take = async sessionId => {
    const taken = await ask(sessionId, 'Profiler.takePreciseCoverage');
    if (taken) {
      write(taken.result);
    }
  };
  const start = async (sessionId, context) => {
    await quietly(ask(sessionId, 'Profiler.enable'));
    await quietly(ask(sessionId, 'Profiler.startPreciseCoverage', COVERAGE));
    const go = () => quietly(ask(sessionId, 'Runtime.runIfWaitingForDebugger'));
    const timers = [setInterval(() => void quietly(take(sessionId)), WORKER_EVERY)];
    if (shared) {
      timers.push(setInterval(() => void go(), SHARED_EVERY));
    }
    for (const timer of timers) {
      timer.unref();
    }
    workers.set(sessionId, { timers, context });
    await go();
  };
  cdp.on('Target.receivedMessageFromTarget', ({ message }) => {
    const { id, result } = JSON.parse(message);
    asked.get(id)?.done(result);
    asked.delete(id);
  });
  cdp.on('Target.attachedToTarget', ({ sessionId, targetInfo }) => void start(sessionId, targetInfo.browserContextId));
  const gone = sessionId => {
    for (const timer of workers.get(sessionId)?.timers ?? []) {
      clearInterval(timer);
    }
    workers.delete(sessionId);
    /* what was asked of a worker that is gone gets no answer */
    for (const [id, one] of asked) {
      if (one.sessionId === sessionId) {
        one.done(undefined);
        asked.delete(id);
      }
    }
  };
  cdp.on('Target.detachedFromTarget', ({ sessionId }) => {
    gone(sessionId);
  });
  if (shared) {
    cdp.on('Target.targetCreated', ({ targetInfo: { type, targetId } }) => {
      if (type === 'shared_worker') {
        void quietly(cdp.send('Target.attachToTarget', { targetId, flatten: false }));
      }
    });
    await cdp.send('Target.setDiscoverTargets', { discover: true });
  } else {
    await cdp.send('Target.setAutoAttach', {
      autoAttach: true,
      waitForDebuggerOnStart: true,
      flatten: false,
      filter: [{ type: 'worker', exclude: false }],
    });
  }
  const of = context =>
    [...workers].filter(([, one]) => !context || one.context === context).map(([sessionId]) => sessionId);
  return {
    take: context => within(WORKER_WITHIN, Promise.all(of(context).map(sessionId => quietly(take(sessionId))))),
    /* a shared worker stays, without running, for as long as a session is on it */
    leave: context =>
      Promise.all(
        of(context).map(sessionId => {
          gone(sessionId);
          return quietly(cdp.send('Target.detachFromTarget', { sessionId }));
        }),
      ),
  };
}

const measured = new WeakMap();
async function measure(page, shared) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.startPreciseCoverage', COVERAGE);
  const workers = await measureWorkers(cdp);
  const { targetInfo } = await cdp.send('Target.getTargetInfo');
  const context = targetInfo.browserContextId;
  /* a worker that pages share ends with the last of them */
  const ofWorkers = () => Promise.all([workers.take(), shared.take(context)]);
  return {
    context,
    workers: ofWorkers,
    take: async () => {
      await ofWorkers();
      write((await cdp.send('Profiler.takePreciseCoverage')).result);
    },
  };
}
/* writes what ran in a page, where it is still there */
const taken = page => within(PAGE_WITHIN, quietly(Promise.resolve(measured.get(page)).then(one => one?.take())));
const before = (object, name, first) => {
  const then = object[name].bind(object);
  object[name] = async (...given) => {
    await first();
    return then(...given);
  };
};
const pagesOf = context => Promise.all(context.pages().map(taken));
function watch(context, shared) {
  /* what the browser calls the context, which only a page of it says */
  let named;
  context.on('page', page => {
    const one = quietly(measure(page, shared));
    measured.set(page, one);
    void one.then(said => (named ??= said?.context));
    before(page, 'close', () => taken(page));
    for (const goes of ['goto', 'reload']) {
      before(page, goes, () => one.then(said => said?.workers()));
    }
  });
  const close = context.close.bind(context);
  context.close = async (...how) => {
    await pagesOf(context);
    await close(...how);
    if (named) {
      await shared.leave(named);
    }
  };
  const newPage = context.newPage.bind(context);
  context.newPage = async () => {
    const page = await newPage();
    await measured.get(page);
    return page;
  };
  return context;
}

const { chromium } = playwright;
if (out) {
  const launch = chromium.launch.bind(chromium);
  chromium.launch = async options => {
    const browser = await launch(options);
    const shared = await measureWorkers(await browser.newBrowserCDPSession(), { shared: true });
    const newContext = browser.newContext.bind(browser);
    browser.newContext = async given => watch(await newContext(given), shared);
    /* a page of the browser itself has a context of its own, which closes with it */
    browser.newPage = async given => {
      const context = await browser.newContext(given);
      const page = await context.newPage();
      const close = page.close.bind(page);
      page.close = async (...how) => {
        await close(...how);
        await context.close();
      };
      return page;
    };
    before(browser, 'close', () => Promise.all(browser.contexts().map(pagesOf)));
    return browser;
  };
}
