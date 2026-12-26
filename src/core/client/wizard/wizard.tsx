/* What the New Project wizard looks like: its frame, the list of its steps, and what each step asks. What a click or a
   key does is handed to it by wizard.ts. */
import type { SolutionSizeInfo, WizardFieldInfo } from '../../storage';
import type { VNode } from 'preact';
import { ico } from '../common/symbols';

/* the kinds of solution, from the smallest to the largest; choose gets the one that was clicked and whether it was
   clicked a second time; press gets the one a key was pressed on, and says whether the key was meant for it */
export const Sizes = ({
  sizes,
  sizeId,
  choose,
  press,
  label = 'Kind of solution',
}: {
  sizes: readonly SolutionSizeInfo[];
  sizeId: string;
  label?: string;
  choose: (id: string, again: boolean) => void;
  press: (id: string, key: string) => boolean;
}): VNode => (
  <div class="wz-sizes" role="radiogroup" aria-label={label}>
    {sizes.map(size => (
      <button
        type="button"
        class={'wz-size' + (size.id === sizeId ? ' on' : '')}
        role="radio"
        aria-checked={size.id === sizeId}
        data-size={size.id}
        title={`${size.about} ${size.parts.join(' · ')}`}
        onClick={event => {
          choose(size.id, event.detail > 1);
        }}
        onKeyDown={event => {
          if (press(size.id, event.key)) {
            event.preventDefault();
          }
        }}
      >
        <span class="wz-top">
          {ico(size.icon)}
          <b>{size.label}</b>
          <span class="wz-scale" title={`Size ${size.scale} of ${sizes.length}`}>
            {sizes.map((_, i) => (
              <i class={i < size.scale ? 'on' : undefined}></i>
            ))}
          </span>
        </span>
        <small>{size.about}</small>
      </button>
    ))}
  </div>
);

/* The fields of work a project can be for (etalii.adp spec 127), as the tools of the build say them: a project is for
   one or more, and the field of software is one among them. choose gets the one that was clicked. */
export const Fields = ({
  fields,
  chosen,
  choose,
}: {
  fields: readonly WizardFieldInfo[];
  chosen: readonly string[];
  choose: (id: string) => void;
}): VNode => (
  <div class="wz-fields" role="group" aria-label="What the project is for">
    {fields.map(field => {
      const on = chosen.includes(field.id);
      return (
        <button
          type="button"
          class={'wz-field' + (on ? ' on' : '')}
          role="checkbox"
          aria-checked={on}
          data-field={field.id}
          title={field.about}
          onClick={() => {
            choose(field.id);
          }}
        >
          <span class="wz-top">
            {ico(field.icon)}
            <b>{field.label}</b>
          </span>
          <small>{field.about}</small>
        </button>
      );
    })}
  </div>
);

/* what the card of a tool says, and where on the page it is */
export interface Carded {
  readonly label: string;
  readonly about: string;
  /* the address of its small picture, which is shown where there is one */
  readonly picture: string;
  /* what a project that keeps it starts with */
  readonly starts: string;
  readonly here: boolean;
  readonly top: number;
  readonly left: number;
}
/* The card of the tool that is pointed at or has the focus: its picture where it has one, what it is, what a project
   starts with when it is kept, and that it does not run here where it does not. Every tool on the page is described by
   it (aria-describedby), so a screen reader says it with the tool. Nothing of it is asked for until a tool is pointed
   at. */
export const ToolCard = ({ card }: { card: Carded | null }): VNode => (
  <div
    id="wz-card"
    class="wz-card"
    role="tooltip"
    hidden={!card}
    style={card ? { top: `${card.top}px`, left: `${card.left}px` } : undefined}
  >
    {card && (
      <>
        {card.picture && (
          <img
            key={card.picture}
            src={card.picture}
            alt=""
            width={300}
            height={188}
            onError={event => {
              event.currentTarget.hidden = true;
            }}
          />
        )}
        <b>{card.label}</b>
        <p>{card.about}</p>
        <p class="wz-starts">{card.starts}</p>
        {!card.here && <p class="wz-away">It runs in the program on your own computer, and cannot be kept here.</p>}
      </>
    )}
  </div>
);
/* what a tool on the page tells when it is pointed at or gets the focus, and when that ends */
export type Point = (tool: string | null, at?: HTMLElement) => void;
export const pointing = (tool: string, point: Point): object => ({
  'aria-describedby': 'wz-card',
  onPointerEnter: (event: { currentTarget: HTMLElement }) => {
    point(tool, event.currentTarget);
  },
  onPointerLeave: () => {
    point(null);
  },
  /* the focus that the keyboard gave: a step that opens with its first tool focused shows no card unasked */
  onFocus: (event: { currentTarget: HTMLElement }) => {
    if (event.currentTarget.matches(':focus-visible')) {
      point(tool, event.currentTarget);
    }
  },
  onBlur: () => {
    point(null);
  },
});

/* Where a person says in their own words what they want to do (etalii.adp spec 127): what is typed is only shown here,
   and is kept nowhere. */
export const Described = ({
  described,
  describe,
  helping,
  help,
}: {
  described: string;
  describe: (text: string) => void;
  /* whether the questions are being asked, and what asks them or ends them */
  helping: boolean;
  help: () => void;
}): VNode => (
  <div class="wz-describe">
    <label class="wz-seek wz-described">
      {ico('search')}
      <input
        id="wz-described"
        type="search"
        placeholder="Or say what you want to do, such as: plan a move, write a score, map our routes"
        aria-label="Say what you want to do"
        aria-controls="wz-proposals"
        autocomplete="off"
        spellcheck={false}
        value={described}
        onInput={event => {
          describe(event.currentTarget.value);
        }}
      />
    </label>
    <button type="button" class="btn" data-help="" aria-pressed={helping} onClick={help}>
      {helping ? 'Back to the fields' : 'Help me choose'}
    </button>
  </div>
);

/* A question for a person who does not know what to type (wizard-guide.ts): its answers, of which more than one can be
   chosen, and the ways on: with what was chosen, or past it. */
export const Asked = ({
  title,
  at,
  of,
  answers,
  chosen,
  answer,
  on,
}: {
  title: string;
  at: number;
  of: number;
  answers: ReadonlyArray<{ readonly id: string; readonly text: string }>;
  chosen: readonly string[];
  answer: (id: string) => void;
  on: { next: () => void; pass: () => void };
}): VNode => (
  <section class="wz-asked" aria-labelledby="wz-asked-t">
    <h4 id="wz-asked-t">
      {title} <span>Question {at}. Choose what fits, one or more.</span>
    </h4>
    <div class="wz-answers" role="group" aria-labelledby="wz-asked-t">
      {answers.map(one => {
        const on = chosen.includes(one.id);
        return (
          <button
            type="button"
            class={'wz-say' + (on ? ' on' : '')}
            role="checkbox"
            aria-checked={on}
            data-ans={one.id}
            onClick={() => {
              answer(one.id);
            }}
          >
            {one.text}
          </button>
        );
      })}
    </div>
    <div class="wz-asked-on">
      <button type="button" class="btn" data-pass="" onClick={on.pass}>
        {at < of ? 'Pass this question' : 'Pass'}
      </button>
      <button type="button" class="btn pri" data-answered="" disabled={!chosen.length} onClick={on.next}>
        {at < of ? 'Next question' : 'Show what fits'}
      </button>
    </div>
  </section>
);

/* what is shown of a proposal: a tool or a choice of the detailed way, the field it is of, and the typed words that
   made it fit */
export interface Proposed {
  readonly id: string;
  readonly label: string;
  readonly about: string;
  readonly icon: string;
  readonly field: string;
  /* why it is proposed, in words */
  readonly why: string;
  readonly here: boolean;
  readonly kept: boolean;
  /* whether it is a tool, which has a card, and no choice of the detailed way */
  readonly tool: boolean;
}
/* The tools that fit what was typed, the best first, in the place of what the fields bring: each says why it is there
   and is kept or put back with one press. Where nothing fits, that is said, and the fields are what there is. */
export const Proposals = ({
  proposed,
  none,
  keep,
  point,
}: {
  proposed: readonly Proposed[];
  /* what is said where nothing fits */
  none: string;
  keep: (id: string) => void;
  point: Point;
}): VNode => (
  <section id="wz-proposals" class="wz-proposals" aria-label="What fits" aria-live="polite">
    {proposed.length ? (
      proposed.map(one => (
        <button
          type="button"
          class={'wz-prop' + (one.kept ? ' on' : '')}
          role="checkbox"
          aria-checked={one.kept}
          data-prop={one.id}
          aria-disabled={!one.here}
          onClick={() => {
            keep(one.id);
          }}
          {...(one.tool ? pointing(one.id, point) : {})}
        >
          {ico(one.icon)}
          <span class="wz-propn">
            <b>{one.label}</b>
            <span class="wz-of">{one.field}</span>
          </span>
          <small>{one.about}</small>
          <em>{one.why}</em>
        </button>
      ))
    ) : (
      <div class="hint wz-none" role="status">
        {none}
      </div>
    )}
  </section>
);
