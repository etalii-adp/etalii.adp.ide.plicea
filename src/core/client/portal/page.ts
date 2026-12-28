/* What every page does when it starts: the ADP mark, the links and buttons that go to another page, and the popups. */
import { h } from 'preact';
import { $$, draw, elementOf, followTyping, hit } from './dom';
import { Mark, MarkAsPageIcon } from './mark.tsx';
import { personal } from '../../storage/local';
import { session } from '../../storage/local/session-kept';
import { go, wireNav } from './nav';
import { here, type PageName } from './pages';
import { toast, wirePopups } from './dialogs/popups';
import { applyPrefs } from './prefs';

/* every .logo-slot on the page gets the mark at its data-size, and the browser tab gets it too */
function mountMark(): void {
  $$('.logo-slot').forEach(slot => {
    draw(slot, h(Mark, { size: slot.dataset.size ?? '24' }));
  });
  for (const scheme of ['light', 'dark'] as const) {
    document.head.append(elementOf(h(MarkAsPageIcon, { scheme })));
  }
}

/* Starts a page: its mark, its navigation and its popups, and what happens when nobody is signed in any more. */
export function startPage(with_: { signedOut?: () => void } = {}): void {
  followTyping();
  mountMark();
  wireNav();
  wirePopups();
  /* a storage that has accounts says when nobody is signed in any more, here or because of another window: the page
     that shows then is the sign-in page, or what a page with a sign-in of its own shows for it */
  session.onEnded(
    with_.signedOut ??
      (() => {
        if (here !== 'login') {
          go('login');
        }
      }),
  );
  /* the settings the storage keeps of a person are the ones the page shows, once they are here */
  personal.onTaken(applyPrefs);
  /* a button with data-go goes to that page; one with data-nyi names something that is not there yet */
  document.addEventListener('click', event => {
    const to = hit(event, '[data-go]');
    if (to) {
      go(to.dataset.go as PageName);
    }
    const notBuilt = hit(event, '[data-nyi]');
    if (notBuilt) {
      toast(notBuilt.dataset.nyi + ' is not available yet.');
    }
  });
}
