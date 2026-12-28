/* What a page does where the website refuses one of its own scripts or style sheets, as it now and then does while a new
   version is published: a script that did not load, or one it imports, leaves the page blank, since nothing of the page
   runs that could say so. The page loads again by itself a few times, and says so from the second time on. This runs in
   the head (boot.ts), before the files it watches, and so uses nothing but the browser. */
import { visit } from '../../../storage/local';

/* how long to wait before each time the page loads again, in ms; after that it is the person's to try */
const LOAD_AGAIN: readonly number[] = [500, 3000, 10_000, 30_000];

/* what the page is of: its scripts, without which it shows nothing, and its style sheets */
const kindOf = (target: EventTarget | null): 'script' | 'style' | undefined =>
  target instanceof HTMLScriptElement && target.src
    ? 'script'
    : target instanceof HTMLLinkElement && target.rel === 'stylesheet'
      ? 'style'
      : undefined;

/* the notice of a page that has nothing else to show, as away.tsx draws it for a storage that does not answer */
function say(itself: boolean): void {
  const veil = document.createElement('div');
  veil.className = 'veil';
  const box = document.createElement('div');
  box.className = 'dlg';
  box.setAttribute('role', 'alertdialog');
  box.setAttribute('aria-labelledby', 'refused-t');
  const title = document.createElement('h2');
  title.id = 'refused-t';
  title.textContent = 'This page could not be loaded';
  const why = document.createElement('p');
  why.textContent = `A part of Plicea could not be loaded from the website.${itself ? ' The page tries again by itself.' : ''}`;
  const acts = document.createElement('div');
  acts.className = 'acts';
  const again = document.createElement('button');
  again.className = 'btn pri';
  again.textContent = 'Try Again';
  again.addEventListener('click', () => {
    location.reload();
  });
  acts.append(again);
  box.append(title, why, acts);
  veil.append(box);
  document.body.append(veil);
  document.documentElement.classList.add('ready');
  again.focus();
}

/** Watches the scripts and the style sheets the page starts with. */
export function watchRefused(): void {
  let refused = false;
  const onError = (event: Event): void => {
    const kind = kindOf(event.target);
    if (!kind || refused) {
      return;
    }
    const times = Number(visit.get('loaded-again')) || 0;
    const wait = LOAD_AGAIN[times];
    visit.set('loaded-again', String(times + 1));
    /* a browser that keeps no count would load the page again for good */
    const itself = wait !== undefined && visit.get('loaded-again') === String(times + 1);
    /* a page without one of its style sheets still works: it is not taken from the person once the tries are over */
    if (kind === 'style' && !itself) {
      return;
    }
    refused = true;
    if (itself) {
      setTimeout(() => {
        location.reload();
      }, wait);
    }
    if (kind === 'script' && (times > 0 || !itself)) {
      if (document.readyState === 'loading') {
        addEventListener('DOMContentLoaded', () => {
          say(itself);
        });
      } else {
        say(itself);
      }
    }
  };
  /* the failure of a file is told to its element alone, on the way down to it */
  addEventListener('error', onError, true);
  addEventListener('load', () => {
    /* what a page adds once it runs is loaded by whoever adds it */
    removeEventListener('error', onError, true);
    if (!refused) {
      visit.set('loaded-again', '');
    }
  });
}
