/* Going from one page to another without a hard cut. Where the browser runs a view transition between two documents
   (transitions.css asks for it), a link simply navigates. Elsewhere the page turns out before it leaves and the next
   one turns in. */
import { hit } from './dom';
import { visit } from '../../storage/local';
import { base, here, pageOf, pages, type PageName } from './pages';
import { closePopup } from './dialogs/popups';

const pageUrl = (page: PageName): string => base + (page === 'start' ? '' : page + '/') + 'index.html';
/* the browser knows view transitions between documents, and the last arrival did not show otherwise (boot.ts) */
const smooth = 'CSSViewTransitionRule' in window && visit.get('transition') !== 'no';
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Where the page is on its way to. Asked for the same page again, as by the second click of a double click, it
   goes on as it is: a second navigation would cut the first one off in the middle of its transition, which the
   browser reports as an error of the page. A page that is shown again, as after Back, is on its way nowhere. */
let leavingFor = '';
const shownAgain = (): void => {
  leavingFor = '';
};

function leave(url: string): void {
  if (url === leavingFor) {
    return;
  }
  leavingFor = url;
  visit.set('from', here);
  if (smooth || still) {
    location.href = url;
    return;
  }
  const root = document.documentElement;
  root.classList.toggle('back', pages.indexOf(pageOf(url)) < pages.indexOf(here));
  root.classList.add('leaving');
  setTimeout(() => {
    location.href = url;
  }, 200);
}

/* Goes to another page of Plicea, unless it is the one that shows. */
export function go(page: PageName): void {
  if (page === here) {
    return;
  }
  closePopup();
  leave(pageUrl(page));
}

/* a page calls this once it has drawn itself */
export function pageReady(): void {
  /* ready shows the page, and comes by itself a moment after the page loaded should a script fail (boot.ts); drawn
     says that the page's own scripts drew and wired it */
  document.documentElement.classList.add('ready', 'drawn');
}

/* links between the pages carry data-nav; and a page that is shown again may be left again */
export function wireNav(): void {
  addEventListener('pageshow', shownAgain);
  document.addEventListener('click', event => {
    const link = hit<HTMLAnchorElement>(event, 'a[data-nav]');
    if (
      !link ||
      event.defaultPrevented ||
      event.button ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    if (pageOf(link.href) !== here) {
      leave(link.href);
    }
  });
}
