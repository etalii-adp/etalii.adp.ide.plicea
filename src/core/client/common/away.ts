/* What a page shows when the storage does not answer while the page starts: there is nothing to draw the page from, so
   it says so and offers to try again. */
import { h } from 'preact';
import { Away } from './away.tsx';
import { raise } from './dom';
import { pageReady } from './nav';
import { Refused } from '../../storage';
import { reason } from './reason';
import { present } from '../../platform/present';

/* runs a page's start; when the storage cannot be reached, the page comes up with the notice instead */
export function startStored(start: () => Promise<void>): void {
  start().catch((error: unknown) => {
    /* nobody is signed in: the sign-in page is on its way (page.ts), and there is nothing to say here */
    if (error instanceof Refused && error.code === 'signed-out') {
      return;
    }
    const element = raise(
      h(Away, {
        why: reason(error),
        again: () => {
          location.reload();
        },
      }),
    );
    pageReady();
    present(element.querySelector('button'), "element.querySelector('button')").focus();
  });
}
