/* What a tool window and the stripes beside the docks look like. */
import type { VNode } from 'preact';
import { ico } from '../../../../tools/ide/ide-symbols/client/icon.tsx';

/* a tool window: its header with what it adds itself (data-pa), and where it draws its content; more gets the button
   that asks where the tool window goes */
export const Panel = ({
  id,
  title,
  hide,
  more,
}: {
  id: string;
  title: string;
  hide: () => void;
  more: (button: HTMLElement) => void;
}): VNode => (
  <section class="panel" data-panel={id}>
    <header class="ph">
      <b>{title}</b>
      <span data-pa="" style="display:flex;gap:2px"></span>
      <button class="ib" data-pm="" title="Move or hide this tool window" onClick={event => more(event.currentTarget)}>
        {ico('more')}
      </button>
      <button class="ib" data-hide="" title="Hide" onClick={hide}>
        {ico('minus')}
      </button>
    </header>
    <div class="pb"></div>
  </section>
);

/* the button of a tool window on a stripe */
export interface StripeButton {
  id: string;
  title: string;
  icon: string;
  on: boolean;
}
/* the buttons of the tool windows of one place, with what the place is called */
export interface StripeGroup {
  place: string;
  title: string;
  buttons: readonly StripeButton[];
}
/* A stripe, as a JetBrains IDE has it: at its top the buttons of the two groups of its side, the second under a line,
   and at its bottom the buttons of the group of the bottom that is on its side. toggle gets the tool window whose
   button was clicked, grab the one whose button is pressed, which may become a drag to another place, and more the
   one whose button was clicked with the right button, which asks for its menu. */
export const Stripe = ({
  top,
  split,
  bottom,
  toggle,
  grab,
  more,
}: {
  top: StripeGroup;
  split: StripeGroup;
  bottom: StripeGroup;
  toggle: (id: string) => void;
  grab: (id: string, event: PointerEvent) => void;
  more: (id: string, event: MouseEvent) => void;
}): VNode => {
  const group = (of: StripeGroup): VNode => (
    <div class="st-g" data-place={of.place} aria-label={of.title}>
      {of.buttons.map(stripeButton => (
        <button
          key={stripeButton.id}
          class={'sb' + (stripeButton.on ? ' on' : '')}
          data-tw={stripeButton.id}
          title={stripeButton.title}
          aria-label={stripeButton.title}
          onClick={() => toggle(stripeButton.id)}
          onPointerDown={event => grab(stripeButton.id, event)}
          onContextMenu={event => {
            event.preventDefault();
            more(stripeButton.id, event);
          }}
        >
          {ico(stripeButton.icon)}
        </button>
      ))}
    </div>
  );
  return (
    <>
      <div class="st-up">
        {group(top)}
        <hr class={'st-sep' + (split.buttons.length ? '' : ' none')} />
        {group(split)}
      </div>
      {group(bottom)}
    </>
  );
};
