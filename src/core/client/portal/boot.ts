/* Runs in the head of every page, before the first paint. It applies the theme, font size and density chosen in the
   IDE's settings, and works out how this page was reached, so the style sheets can turn the page in from the right
   side. */
import { perhaps } from '../../platform/present';
import { moveFormerNames, visit } from '../../storage/local';
import { here, pageOf, pages, type PageName } from './pages';
import { applyPrefs } from './prefs';
import { watchRefused } from './dialogs/refused';
import { ignored } from '../../log';

const root = document.documentElement;

/* A transition that does not happen after all is nothing that went wrong: another navigation cut this one off, as
   when a page is reloaded while it is on its way to the next one, or the page is not in view. The browser then
   rejects what the transition promised, and a rejection nobody takes is an error of the page. It is taken here. */
function quiet(transition: ViewTransition | null): void {
  if (!transition) {
    return;
  }
  for (const promised of [transition.ready, transition.finished, transition.updateCallbackDone]) {
    promised.catch(ignored('client/boot'));
  }
}

/* Which way the page turns in, by the page that was left; true where it was reached from another of these pages. */
function turnIn(): boolean {
  /* the page that was left, as the visit remembers it; without it the page turns in the forward way */
  let from = (visit.get('from') || null) as PageName | null;
  visit.set('from', '');
  const came = !!from;
  const leftUrl = perhaps(window.navigation)?.activation?.from?.url;
  if (leftUrl) {
    from = pageOf(leftUrl);
  }
  if (from && pages.indexOf(from) > pages.indexOf(here)) {
    root.classList.add('back');
  }
  return came;
}

/* What the browser tells of the turn from one page to another. A browser that runs a view transition between the two
   documents does the turn itself, so the page's own turn-in stays off; whether it did is remembered, so the next page
   knows if it has to turn out by itself. */
function followTurns(came: boolean): void {
  addEventListener('pageswap', event => {
    quiet(event.viewTransition);
  });
  addEventListener('pagereveal', event => {
    quiet(event.viewTransition);
    if (event.viewTransition) {
      root.classList.add('vt');
    }
    if (came) {
      visit.set('transition', event.viewTransition ? 'yes' : 'no');
    }
  });
  /* a page that comes back from the back/forward cache is shown as it was left */
  addEventListener('pageshow', event => {
    if (event.persisted) {
      root.classList.remove('leaving');
      root.classList.add('ready');
    }
  });
}

/* A page shows itself once its scripts have drawn it (pageReady in nav.ts); should a script fail, it still shows. A
   storage that is still loading what it starts from after the page loaded, as the storage in the page loads the
   examples, says so with the class loading (connect in storage/index.ts), and the page waits for it, up to a limit. */
const LOADING_AT_MOST_MS = 10_000;
/* how long a page that has not drawn itself is waited for where no storage is loading: a storage in a worker answers
   a moment after the page loaded, and a page that showed before it was drawn and wired took no key yet */
const DRAWN_WITHIN_MS = 3000;
function showAnyway(): void {
  const begun = Date.now();
  const show = (): void => {
    const since = Date.now() - begun;
    if (root.classList.contains('drawn')) {
      return;
    }
    if (root.classList.contains('loading') ? since < LOADING_AT_MOST_MS : since < DRAWN_WITHIN_MS) {
      setTimeout(show, 30);
    } else {
      root.classList.add('ready');
    }
  };
  addEventListener('load', show);
}

function boot(): void {
  watchRefused();
  moveFormerNames();
  applyPrefs();
  followTurns(turnIn());
  showAnyway();
}

boot();
