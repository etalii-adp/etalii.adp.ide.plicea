/* What watches a page of Plicea from the outside while it is used. Nothing of it is in Plicea: `watch` hands the browser
   a script that runs in the page before the page's own, and `begin`, `shown` and `end` ask that script what it saw.

   It sees three things: how long the page took to draw again after each key, press, move of the pointer and turn of the
   wheel; how far apart the frames were; and, of every frame that took longer than 50 ms, which functions held it
   (the browser's long animation frames), which places.mjs says in the sources. */

/* runs in the page, so it holds nothing of this module */
function script() {
  /* a frame of a page that is shared, inside another one, is not watched */
  if (window !== window.top) {
    return;
  }
  const seen = { inputs: [], frames: [], long: [] };
  let first;
  let waiting;
  let last;
  let recording = false;
  const channel = new MessageChannel();
  /* the browser has drawn once the task after the frame runs */
  channel.port1.onmessage = ({ data }) => seen.inputs.push(performance.now() - data);
  const input = event => {
    if (!recording || !event.isTrusted) {
      return;
    }
    first ??= event.timeStamp;
    /* of the inputs one frame answers, the first waited longest */
    waiting ??= event.timeStamp;
  };
  for (const type of ['keydown', 'pointerdown', 'pointerup', 'pointermove', 'wheel']) {
    window.addEventListener(type, input, { capture: true, passive: true });
  }
  /* a step that is to change the page and changes nothing measured nothing, which run.mjs says */
  let changes = 0;
  new MutationObserver(list => (changes += list.length)).observe(document, {
    subtree: true,
    childList: true,
    attributes: true,
    characterData: true,
  });
  window.addEventListener('scroll', () => changes++, { capture: true, passive: true });
  let sought;
  const frame = now => {
    if (recording && last !== undefined) {
      seen.frames.push(now - last);
    }
    last = now;
    if (waiting !== undefined) {
      channel.port2.postMessage(waiting);
      waiting = undefined;
    }
    if (
      sought &&
      [...document.querySelectorAll(sought.selector)].some(
        one => one.checkVisibility() && (!sought.says || one.textContent === sought.says),
      )
    ) {
      sought.done(performance.now() - (first ?? sought.from));
      sought = undefined;
    }
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  const keep = list => {
    for (const one of list.getEntries()) {
      seen.long.push({
        start: one.startTime,
        ms: one.duration,
        blocked: one.blockingDuration,
        layout: one.styleAndLayoutStart ? one.startTime + one.duration - one.styleAndLayoutStart : 0,
        scripts: one.scripts.map(({ duration, sourceURL, sourceFunctionName, sourceCharPosition }) => ({
          ms: duration,
          url: sourceURL,
          name: sourceFunctionName,
          at: sourceCharPosition,
        })),
      });
    }
  };
  const observer = new PerformanceObserver(keep);
  observer.observe({ type: 'long-animation-frame', buffered: true });
  let began = 0;
  window.watched = {
    begin() {
      seen.inputs = [];
      seen.frames = [];
      observer.takeRecords();
      seen.long = [];
      first = undefined;
      waiting = undefined;
      last = undefined;
      changes = 0;
      began = performance.now();
      recording = true;
    },
    shown: (selector, says) => new Promise(done => (sought = { selector, says, done, from: began })),
    /* what was seen since begin(); a long frame is told a moment after it ended */
    async end() {
      await new Promise(done => setTimeout(done, 100));
      recording = false;
      keep({ getEntries: () => observer.takeRecords() });
      return { ...seen, changes, long: seen.long.filter(one => one.start + one.ms > began) };
    },
  };
}

/** has every page of a browser context watched from its start */
export const watch = context => context.addInitScript(script);
export const begin = page => page.evaluate(() => window.watched.begin());
export const end = page => page.evaluate(() => window.watched.end());
/** the milliseconds from the first input since begin(), or from begin() where the page is given none, until a selector
    shows on the page, where asked with a text; it is looked for at every frame */
export const shown = (page, selector, says, within = 20000) =>
  Promise.race([
    page.evaluate(wanted => window.watched.shown(...wanted), [selector, says]),
    new Promise((_, failed) => {
      setTimeout(() => {
        failed(new Error(`${selector} did not show within ${within} ms`));
      }, within).unref();
    }),
  ]);
/** what a page holds in memory once what nothing uses any more is cleared */
export async function memory(page) {
  const session = await page.context().newCDPSession(page);
  /* what a closed document leaves is let go in steps: cleared once, some thousands of its elements are still counted */
  for (let time = 0; time < 3; time++) {
    await new Promise(done => setTimeout(done, 300));
    await session.send('HeapProfiler.collectGarbage');
  }
  await session.send('Performance.enable');
  const { metrics } = await session.send('Performance.getMetrics');
  await session.detach();
  const of = name => metrics.find(one => one.name === name).value;
  return { megabytes: of('JSHeapUsedSize') / 1024 / 1024, elements: of('Nodes'), listeners: of('JSEventListeners') };
}
