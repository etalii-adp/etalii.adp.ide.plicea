/* Drawing the wizard again whenever something is chosen, as a page that turns. */
import { $, $$, $maybe, draw } from '../../portal/dom';
import { nth, present } from '../../../platform/present';
import { STEPS, TURN, still } from '../steps';
import { pageReady } from '../../portal/nav';
import type { ReadyWizardParts } from './wizard-told';
import type { WizardPicksParts } from './wizard-picks';
import type { WizardViewParts } from './wizard-view';

/** Drawing the wizard again whenever something is chosen, as a page that turns. */
export function startWizardTurns(
  { stage, wizard, askSoon, page }: ReadyWizardParts,
  { point, close }: WizardPicksParts,
  { view }: WizardViewParts,
): void {
  /* One step turns into another: what the step that is left asked stays as a picture that goes to the side it came
     from, while what the next one asks comes in from the other side, both fading all the way, in the same time and at
     the same pace. Going back turns the other way. */
  function turn(was: HTMLElement | null, by: number): void {
    const now = $maybe('.wz-page', stage);
    if (!was || !now) {
      return;
    }
    const far = by * 36;
    const rect = now.getBoundingClientRect();
    const within = present(now.parentElement, 'now.parentElement').getBoundingClientRect();
    was.classList.add('was');
    was.setAttribute('aria-hidden', 'true');
    for (const element of [was, ...$$('[id]', was)]) {
      element.removeAttribute('id');
    }
    Object.assign(was.style, {
      left: `${rect.left - within.left}px`,
      top: `${rect.top - within.top}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
    });
    present(now.parentElement, 'now.parentElement').append(was);
    const over = (): void => {
      was.parentNode?.removeChild(was);
    };
    was
      .animate(
        [
          { opacity: 1, transform: 'translateX(0px)' },
          { opacity: 0, transform: `translateX(${-far}px)` },
        ],
        TURN,
      )
      .finished.then(over, over);
    now.animate(
      [
        { opacity: 0, transform: `translateX(${far}px)` },
        { opacity: 1, transform: 'translateX(0px)' },
      ],
      TURN,
    );
  }
  function render(focus = true): void {
    const at = nth(STEPS, wizard.step);
    wizard.reached = Math.max(wizard.reached, wizard.step);
    askSoon();
    /* what was typed to find something is of the step it was typed on, and so is what was said to be left out */
    if (wizard.step !== wizard.shows) {
      point(null);
      wizard.sought = '';
      wizard.gone = wizard.saysGone ? wizard.gone : 0;
    }
    wizard.saysGone = false;
    const scroll = $maybe('.wz-list', stage)?.scrollTop ?? 0;
    /* a picture of the step that is left, taken while it still shows */
    const left = wizard.step === wizard.shows || still ? null : $maybe('.wz-page:not(.was)', stage);
    const was = left ? (left.cloneNode(true) as HTMLElement) : null;
    draw(stage, view());
    turn(was, wizard.step > wizard.shows ? 1 : -1);
    wizard.shows = wizard.step;
    const list = $maybe('.wz-list', stage);
    if (list) {
      list.scrollTop = scroll;
    }
    if (!focus) {
      return;
    }
    if (at.id === 'repository') {
      $('[data-next]', stage).focus();
    } else if (at.id === 'name') {
      const field = $<HTMLInputElement>('#wz-name', stage);
      field.focus();
      field.select();
    } else {
      (
        $maybe('.wz-size.on', stage) ??
        $maybe('.wz-ex.on', stage) ??
        $maybe('.wz-body button', stage) ??
        $('[data-next]', stage)
      ).focus();
    }
  }
  page.render = render;
  /* Escape leaves the wizard as Cancel does */
  addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.defaultPrevented) {
      close();
    }
  });
  page.render();
  pageReady();
}
