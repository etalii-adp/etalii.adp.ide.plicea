/* What the New Project wizard looks like: its frame, the list of its steps, and what each step asks. What a click or a
   key does is handed to it by wizard.ts. */
import type { ComponentChild, VNode } from 'preact';
import { ico } from '../common/symbols';
import type {
  ProjectExampleInfo,
  RecipeAreaInfo,
  RecipeInfo,
  SolutionSizeInfo,
  WizardFieldInfo,
  WizardQuestionInfo,
  WizardToolInfo,
  WorkspaceInfo,
} from '../../storage';
import { plural } from '../../storage/text';
import type { AreaLine, QuestionLine, Stop } from './wizard-answers';
import { type Level, type Drawn, useSteps } from './wizard-shared';

/* the steps at the side: the one the wizard is at, the ones that are done, and the ones that cannot be gone to yet.
   skipped says the project is made as a copy of an example, which the steps between the first and the last two (its
   name, and where its repository goes) ask nothing about. */
const Steps = (props: {
  labels: readonly string[];
  step: number;
  reached: number;
  sized: boolean;
  skipped: readonly number[];
  go: (step: number) => void;
}): VNode => {
  const { asksNothing, labels, step, reached, sized, go } = useSteps(props);

  return (
    <>
      {labels.map((label, i) => (
        <li>
          <button
            type="button"
            class={'wz-step' + (i === step ? ' on' : '') + (i < step && !asksNothing(i) ? ' done' : '')}
            data-step={i}
            aria-current={i === step ? 'step' : undefined}
            disabled={i > reached || (i > 0 && !sized) || asksNothing(i)}
            onClick={() => {
              go(i);
            }}
          >
            <span class="wz-n">{i < step && !asksNothing(i) ? ico('check') : i + 1}</span>
            {label}
          </button>
        </li>
      ))}
    </>
  );
};

/* The wizard: the steps, the step it is at with what that step asks (body), and the way back and on. busy says a
   project is being made. What a step asks is a piece of its own (wz-page), which turns into that of the next step. */
export const Wizard = ({
  labels,
  step,
  reached,
  sized,
  skipped,
  creates,
  named,
  summary,
  left,
  forget,
  title,
  about,
  at,
  body,
  note,
  busy,
  on,
}: {
  labels: readonly string[];
  step: number;
  reached: number;
  sized: boolean;
  skipped: readonly number[];
  /* whether nothing keeps the project from being made now */
  creates: boolean;
  /* the name, where the step asks it beside its title: the first */
  named: ComponentChild;
  /* what would be made now, under the steps */
  summary: ComponentChild;
  /* the offer to go on with a wizard that was left, and the act that forgets what the wizard remembers, where there
     is something */
  left: ComponentChild;
  forget: (() => void) | null;
  title: string;
  about: string;
  at: string;
  body: ComponentChild;
  note: string;
  busy: boolean;
  on: { close: () => void; back: () => void; step: (step: number) => void; next: () => void; create: () => void };
}): VNode => (
  <form
    class="sheet wz"
    aria-labelledby="wz-t"
    novalidate
    onSubmit={event => {
      event.preventDefault();
      on.next();
    }}
  >
    <aside class="wz-steps">
      <h2>New Project</h2>
      <ol>
        <Steps labels={labels} step={step} reached={reached} sized={sized} skipped={skipped} go={on.step} />
      </ol>
      {left}
      {summary}
      {forget && (
        <button type="button" class="wz-forget" data-forget="" onClick={forget}>
          Forget what the wizard remembers
        </button>
      )}
    </aside>
    <div class="wz-main">
      <div class="wz-page">
        <header class={named ? 'wz-head' : undefined}>
          <div>
            <h3 id="wz-t">{title}</h3>
            <p>{about}</p>
          </div>
          {named}
        </header>
        <div class="wz-body" data-at={at}>
          {body}
        </div>
      </div>
      <footer>
        <span class="wz-note">{note}</span>
        <button type="button" class="btn" data-x="" onClick={on.close}>
          Cancel
        </button>
        <button type="button" class="btn" data-back="" hidden={step === 0} onClick={on.back}>
          Back
        </button>
        {/* the last step only makes the project; before it the steps go on, and the project can be made at once */}
        {step < labels.length - 1 ? (
          <>
            <button type="submit" class={'btn' + (creates ? '' : ' pri')} data-next="" disabled={busy || !sized}>
              Next
            </button>
            <button
              type="button"
              class={'btn' + (creates ? ' pri' : '')}
              data-create=""
              disabled={busy || !creates}
              onClick={on.create}
            >
              {busy ? 'Creating…' : 'Create Project'}
            </button>
          </>
        ) : (
          <button type="submit" class="btn pri" data-next="" disabled={busy || !sized}>
            {busy ? 'Creating…' : 'Create Project'}
          </button>
        )}
      </footer>
    </div>
  </form>
);

/* A wizard that was left: what was being made, at which step and when, to go on with or to start again from. It is
   an offer, and nothing of it is applied until it is taken. */
export const Left = ({
  what,
  where,
  goOn,
  again,
}: {
  what: string;
  where: string;
  goOn: () => void;
  again: () => void;
}): VNode => (
  <section class="wz-left" aria-label="A project you were making">
    <b>{what}</b>
    <span>{where}</span>
    <span class="wz-acts">
      <button type="button" class="btn" data-go-on="" onClick={goOn}>
        Go on
      </button>
      <button type="button" data-again="" onClick={again}>
        Start again
      </button>
    </span>
  </section>
);

/* the name of the project, asked on the first step beside what is being built; refused says why it cannot be used,
   while it is typed */
export const Named = ({
  name,
  refused,
  typed,
}: {
  name: string;
  refused: string;
  typed: (value: string) => void;
}): VNode => (
  <div class="wz-named">
    <label htmlFor="wz-name">Name</label>
    <input
      class="in"
      id="wz-name"
      maxlength={60}
      autocomplete="off"
      spellcheck={false}
      value={name}
      placeholder="What it is called"
      aria-invalid={refused ? 'true' : undefined}
      aria-describedby={refused ? 'wz-err' : undefined}
      onInput={event => {
        typed(event.currentTarget.value);
      }}
    />
    <p class="wz-err" id="wz-err" role="alert" hidden={!refused}>
      {refused}
    </p>
  </div>
);

/* What would be made now, under the steps on every one of them: its name, what it is and holds, where it is kept and
   where its repository goes; and what keeps it from being made, each a way to the step it is about. Nothing shows
   before the wizard was told anything. */
export const Summary = ({
  name,
  made,
  place,
  repository,
  stops,
  go,
  last,
  asLast,
  gone,
}: {
  name: string;
  made: string;
  place: string;
  repository: string;
  stops: readonly Stop[];
  go: (stop: Stop) => void;
  /* whether the choices of the last project of this kind can be started from, or are what is chosen, or neither */
  last: 'offered' | 'taken' | '';
  asLast: (take: boolean) => void;
  /* how many things that were kept are no longer offered and were left out */
  gone: number;
}): VNode | null =>
  made || stops.length ? (
    <section class="wz-now" aria-label="What is made" aria-live="polite">
      {made && (
        <>
          <b data-now="name">{name || 'New project'}</b>
          <span data-now="made">{made}</span>
          <span class="mono" data-now="place" title={place}>
            {place}
          </span>
          <span data-now="repository">{repository}</span>
        </>
      )}
      {last && (
        <button
          type="button"
          class="wz-last"
          data-last={last}
          onClick={() => {
            asLast(last === 'offered');
          }}
        >
          {last === 'offered' ? 'As last time' : 'The usual choices'}
        </button>
      )}
      {gone > 0 && (
        <span class="wz-gone" data-gone="" role="status">
          {gone === 1 ? 'One thing' : `${gone} things`} chosen then {gone === 1 ? 'is' : 'are'} no longer offered and{' '}
          {gone === 1 ? 'was' : 'were'} left out.
        </span>
      )}
      {stops.map(stop => (
        <button
          type="button"
          class="wz-stop"
          data-stop={stop.step}
          onClick={() => {
            go(stop);
          }}
        >
          {ico('warning', 'c-yellow')}
          <span>{stop.why}</span>
        </button>
      ))}
    </section>
  ) : null;

const Box = ({ on }: { on: boolean }): VNode => <span class="wz-box">{on ? ico('check') : ''}</span>;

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
const pointing = (tool: string, point: Point): object => ({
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

/* What the fields that are chosen bring, under them: the tools of each field that is no software, each kept or not,
   and under the field of software its kinds of solution (kinds). Nothing where no field is chosen. */
export const Brought = ({
  groups,
  kept,
  toggle,
  kinds,
  point,
}: {
  groups: ReadonlyArray<{ readonly field: WizardFieldInfo; readonly tools: readonly WizardToolInfo[] }>;
  kept: ReadonlySet<string>;
  toggle: (id: string) => void;
  kinds: ComponentChild;
  point: Point;
}): VNode | null =>
  groups.length || kinds ? (
    <section class="wz-brought" aria-label="What the project starts with">
      {kinds && (
        <>
          <h4>
            What kind of software? <span>From one application to a whole solution on a platform.</span>
          </h4>
          {kinds}
        </>
      )}
      {groups.map(({ field, tools }) => (
        <div class="wz-tools" role="group" aria-label={field.label}>
          <h4>
            {field.label} <span>starts with</span>
          </h4>
          {tools.map(tool => {
            const on = kept.has(tool.option);
            return (
              <button
                type="button"
                class={'wz-tool' + (on ? ' on' : '')}
                role="checkbox"
                aria-checked={on}
                data-tool={tool.id}
                aria-disabled={!tool.here}
                onClick={() => {
                  toggle(tool.id);
                }}
                {...pointing(tool.id, point)}
              >
                {ico(tool.icon)}
                {tool.label}
              </button>
            );
          })}
        </div>
      ))}
    </section>
  ) : null;

/* The step of the tools (etalii.adp spec 127, FR-025): every tool of the fields the project is for, by field, each
   with what it is, kept or not; a search finds one by its name, its sentence or the words it is found by. A tool shows
   its card as everywhere. */
export const Tools = ({
  groups,
  kept,
  toggle,
  point,
  sought,
  seek,
}: {
  groups: ReadonlyArray<{ readonly field: WizardFieldInfo; readonly tools: readonly WizardToolInfo[] }>;
  kept: ReadonlySet<string>;
  toggle: (id: string) => void;
  point: Point;
  sought: string;
  seek: (text: string) => void;
}): VNode => (
  <div class="wz-picks">
    <Search sought={sought} what="tools" seek={seek} />
    {groups.some(group => group.tools.length) ? '' : <NoMatch sought={sought} what="tool" seek={seek} />}
    <div class="wz-list wz-pickl">
      {groups
        .filter(group => group.tools.length)
        .map(({ field, tools }) => (
          <section class="wz-pickg" role="group" aria-label={field.label}>
            <h4>
              {ico(field.icon)}
              {field.label}
              <span>{tools.filter(tool => kept.has(tool.option)).length} kept</span>
            </h4>
            {tools.map(tool => {
              const on = kept.has(tool.option);
              return (
                <button
                  type="button"
                  class={'wz-pick' + (on ? ' on' : '')}
                  role="checkbox"
                  aria-checked={on}
                  aria-disabled={!tool.here}
                  data-tool={tool.id}
                  onClick={() => {
                    toggle(tool.id);
                  }}
                  {...pointing(tool.id, point)}
                >
                  <span class="wz-box" aria-hidden="true" />
                  {ico(tool.icon)}
                  <b>{tool.label}</b>
                  <small>{tool.about}</small>
                </button>
              );
            })}
          </section>
        ))}
    </div>
  </div>
);

/* The examples, under the kinds of solution: a project is made as a copy of one in place of answering the questions.
   choose gets the one that was clicked and whether it was clicked a second time; press gets the one a key was pressed
   on, and says whether the key was meant for it. Where there is no example, there is nothing. */
export const Examples = ({
  examples,
  exampleId,
  choose,
  press,
  empty,
  chooseEmpty,
  fieldOf,
}: {
  examples: readonly ProjectExampleInfo[];
  exampleId: string;
  choose: (id: string, again: boolean) => void;
  press: (id: string, key: string) => boolean;
  /* whether a project with nothing in it is what is made, and the click that chooses it, with whether it was a second */
  empty: boolean;
  chooseEmpty: (again: boolean) => void;
  /* what the field of work an example is of is called, or nothing */
  fieldOf: (id: string) => string;
}): VNode | null => {
  const blank = (
    <button
      type="button"
      class={'wz-empty' + (empty ? ' on' : '')}
      role="radio"
      aria-checked={empty}
      data-empty=""
      title="A project with nothing in it, to compose yourself"
      onClick={event => {
        chooseEmpty(event.detail > 1);
      }}
    >
      {ico('folder')}
      Empty project
    </button>
  );
  return examples.length ? (
    <section class="wz-exs">
      <h4>
        Or start from an example <span>A copy of a whole project, to look around in and to change.</span>
        {blank}
      </h4>
      <div class="wz-sizes" role="radiogroup" aria-label="Example">
        {examples.map(example => (
          <button
            type="button"
            class={'wz-ex' + (example.id === exampleId ? ' on' : '')}
            role="radio"
            aria-checked={example.id === exampleId}
            data-example={example.id}
            title={example.parts.join(' · ')}
            onClick={event => {
              choose(example.id, event.detail > 1);
            }}
            onKeyDown={event => {
              if (press(example.id, event.key)) {
                event.preventDefault();
              }
            }}
          >
            {ico(example.icon)}
            <span class="wz-ext">
              <span class="wz-exn">
                <b>{example.name}</b>
                {fieldOf(example.field) && (
                  <span class="wz-of" data-of={example.field}>
                    {fieldOf(example.field)}
                  </span>
                )}
              </span>
              <small>{example.about}</small>
              <span class="wz-parts">{example.parts.join(' · ')}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  ) : (
    <section class="wz-exs">
      <h4>
        Or start with nothing
        {blank}
      </h4>
    </section>
  );
};

/* what is typed to find a choice or a recipe, at the top of a step, and the one line that says nothing matches */
export const Search = ({
  sought,
  what,
  seek,
}: {
  sought: string;
  what: string;
  seek: (text: string) => void;
}): VNode => (
  <label class="wz-seek">
    {ico('search')}
    <input
      id="wz-seek"
      type="search"
      placeholder={`Search ${what}`}
      aria-label={`Search ${what}`}
      autocomplete="off"
      spellcheck={false}
      value={sought}
      onInput={event => {
        seek(event.currentTarget.value);
      }}
    />
  </label>
);
const NoMatch = ({ sought, what, seek }: { sought: string; what: string; seek: (text: string) => void }): VNode => (
  <div class="hint wz-none" role="status">
    No {what} matches "{sought.trim()}".
    <button
      type="button"
      data-clear=""
      onClick={() => {
        seek('');
      }}
    >
      Clear
    </button>
  </div>
);

/* The questions of a step. A question is one line: its choices that are chosen or usual as small switches, and the
   number of the others, which opens it to every choice as a card with what it is. says is told what a switch is when it
   is pointed at or has the focus, and nothing when it is left. */
export const Questions = ({
  lines,
  chosen,
  sought,
  toggle,
  open,
  seek,
  says,
}: {
  lines: ReadonlyArray<QuestionLine<WizardQuestionInfo, WizardQuestionInfo['options'][number]>>;
  chosen: ReadonlySet<string>;
  sought: string;
  toggle: (optionId: string) => void;
  open: (questionId: string) => void;
  seek: (text: string) => void;
  says: (text: string) => void;
}): VNode => (
  <>
    <Search sought={sought} what="choices" seek={seek} />
    {lines.length ? '' : <NoMatch sought={sought} what="choice" seek={seek} />}
    {lines.map(({ question, shown, cards, more }) => (
      <fieldset class={'wz-q' + (cards ? ' open' : '')} data-q={question.id}>
        <legend title={question.about}>
          <b>{question.title}</b>
          {cards && <small>{question.about}</small>}
        </legend>
        <div class={cards ? 'wz-opts' : 'wz-line'}>
          {shown.map(option =>
            cards ? (
              <button
                type="button"
                class={'wz-opt' + (chosen.has(option.id) ? ' on' : '')}
                role="checkbox"
                aria-checked={chosen.has(option.id)}
                data-opt={option.id}
                onClick={() => {
                  toggle(option.id);
                }}
              >
                <Box on={chosen.has(option.id)} />
                <span>
                  <b>{option.label}</b>
                  <small>{option.about}</small>
                </span>
              </button>
            ) : (
              <button
                type="button"
                class={'wz-sw' + (chosen.has(option.id) ? ' on' : '')}
                role="checkbox"
                aria-checked={chosen.has(option.id)}
                data-opt={option.id}
                title={option.about}
                onClick={() => {
                  toggle(option.id);
                }}
                onMouseEnter={() => {
                  says(option.about);
                }}
                onMouseLeave={() => {
                  says('');
                }}
                onFocus={() => {
                  says(option.about);
                }}
                onBlur={() => {
                  says('');
                }}
              >
                <Box on={chosen.has(option.id)} />
                {option.label}
              </button>
            ),
          )}
          {(more > 0 || cards) && !sought.trim() && (
            <button
              type="button"
              class="wz-more"
              data-more={question.id}
              aria-expanded={cards}
              onClick={() => {
                open(question.id);
              }}
            >
              {cards ? 'Fewer' : `${more} more`}
            </button>
          )}
        </div>
      </fieldset>
    ))}
    <p class="wz-said" aria-live="polite" />
  </>
);

const Rows = ({ list, depth }: { list: readonly Level[]; depth: number }): VNode => (
  <>
    {list.map(level => (
      <>
        <div class="wz-row" style={`--d:${depth}`} data-from={level.from.join(' ')}>
          {ico(level.icon, 'c-' + level.colour)}
          <span>{level.name}</span>
        </div>
        <Rows list={level.children} depth={depth + 1} />
      </>
    ))}
  </>
);

export const NoRecipes = (): VNode => (
  <div class="hint">
    No recipe fits these answers, so the hierarchy starts empty. Go back to choose more, or go on and add the first area
    in the Explorer.
  </div>
);

/* The recipes that are offered, area by area, beside the hierarchy the ones that are kept make. An area says how many
   of its recipes are kept, opens to them, and keeps or puts aside all of them at once. points is told the recipe that
   is pointed at or has the focus, and nothing when it is left: what it adds is marked in the hierarchy. */
export const Recipes = ({
  lines,
  offered,
  aside,
  kept,
  tree,
  name,
  root,
  brief,
  sought,
  toggle,
  all,
  open,
  area,
  seek,
  points,
}: {
  lines: ReadonlyArray<AreaLine<RecipeAreaInfo, RecipeInfo>>;
  offered: number;
  aside: ReadonlySet<string>;
  kept: number;
  tree: readonly Level[];
  name: string;
  root: Drawn;
  /* none where no tool of the build writes a brief */
  brief: (Drawn & { name: string }) | undefined;
  sought: string;
  toggle: (recipeId: string) => void;
  all: (kept: boolean) => void;
  open: (area: string) => void;
  area: (area: string) => void;
  seek: (text: string) => void;
  points: (by: 'pointer' | 'focus', recipeId: string) => void;
}): VNode => (
  <div class="wz-two">
    <div class="wz-recs">
      <Search sought={sought} what="recipes" seek={seek} />
      <div class="wz-all">
        <span>
          {plural(kept, 'recipe')} of {offered}
        </span>
        <button
          type="button"
          data-all="1"
          onClick={() => {
            all(true);
          }}
        >
          Select all
        </button>
        <button
          type="button"
          data-all=""
          onClick={() => {
            all(false);
          }}
        >
          Select none
        </button>
      </div>
      <div class="wz-list">
        {lines.length ? '' : <NoMatch sought={sought} what="recipe" seek={seek} />}
        {lines.map(line => {
          const some = line.kept > 0 && line.kept < line.offered;
          return (
            <>
              <h4 class="wz-area" data-area={line.area.name}>
                <button
                  type="button"
                  class={'wz-keep' + (line.kept ? ' on' : '')}
                  role="checkbox"
                  aria-checked={some ? 'mixed' : line.kept > 0}
                  aria-label={`Keep every recipe of ${line.area.name}`}
                  title={
                    line.kept === line.offered
                      ? `Put every recipe of ${line.area.name} aside`
                      : `Keep every recipe of ${line.area.name}`
                  }
                  data-keep={line.area.name}
                  onClick={() => {
                    area(line.area.name);
                  }}
                >
                  <span class="wz-box">{some ? ico('minus') : line.kept ? ico('check') : ''}</span>
                </button>
                <button
                  type="button"
                  class="wz-fold"
                  aria-expanded={line.open}
                  data-fold={line.area.name}
                  onClick={() => {
                    open(line.area.name);
                  }}
                >
                  {ico('chev', line.open ? 'down' : '')}
                  {ico(line.area.icon)}
                  <span>{line.area.name}</span>
                  <small>
                    {line.kept} of {line.offered}
                  </small>
                </button>
              </h4>
              {line.shown.map(recipe => {
                const on = !aside.has(recipe.id);
                return (
                  <button
                    type="button"
                    class={'wz-rec' + (on ? ' on' : '')}
                    role="checkbox"
                    aria-checked={on}
                    data-rec={recipe.id}
                    onClick={() => {
                      toggle(recipe.id);
                    }}
                    onMouseEnter={() => {
                      points('pointer', recipe.id);
                    }}
                    onMouseLeave={() => {
                      points('pointer', '');
                    }}
                    onFocus={() => {
                      points('focus', recipe.id);
                    }}
                    onBlur={() => {
                      points('focus', '');
                    }}
                  >
                    <Box on={on} />
                    <span>
                      <b>{recipe.name}</b>
                      <small>{recipe.about}</small>
                    </span>
                    <span class="wz-count">{plural(recipe.count, 'item')}</span>
                  </button>
                );
              })}
            </>
          );
        })}
      </div>
    </div>
    <div class="wz-tree" aria-label="The hierarchy the project starts with">
      <h4>Hierarchy</h4>
      <div class="wz-row root" style="--d:0">
        {ico(root.icon, 'c-' + root.colour)}
        <span>{name ? name : 'New project'}</span>
      </div>
      <Rows list={tree} depth={1} />
      {brief && (
        <div class="wz-row" style="--d:1">
          {ico(brief.icon, 'c-' + brief.colour)}
          <span>{brief.name}</span>
        </div>
      )}
    </div>
  </div>
);

/* the last step: the name, where the repository goes, and what the wizard was told; typed gets a field and what it
   holds now. fixed says the branch is not to choose: a copy of an example is on the branch the example is on. */
export const Naming = ({
  name,
  path,
  branch,
  fixed,
  folder,
  workspaces,
  chosen,
  choose,
  refused,
  icon,
  summary,
  asked,
  typed,
}: {
  /* the workspaces to choose from where the person has more than one, and the one it is made in */
  workspaces: readonly WorkspaceInfo[];
  chosen: string;
  choose: (id: string) => void;
  name: string;
  path: string;
  branch: string;
  fixed: boolean;
  folder: string;
  refused: string;
  icon: string;
  summary: string;
  asked: ReadonlyArray<readonly [title: string, labels: readonly string[]]>;
  typed: (field: 'name' | 'path' | 'branch', value: string) => void;
}): VNode => (
  <>
    <div class="wz-form">
      <label htmlFor="wz-name">Name</label>
      <input
        class="in"
        id="wz-name"
        maxlength={60}
        autocomplete="off"
        spellcheck={false}
        value={name}
        aria-invalid={refused ? 'true' : undefined}
        aria-describedby={refused ? 'wz-err' : undefined}
        onInput={event => {
          typed('name', event.currentTarget.value);
        }}
      />
      <p class="wz-err" id="wz-err" role="alert" hidden={!refused}>
        {refused}
      </p>
      {workspaces.length > 1 && (
        <>
          <label htmlFor="wz-ws">Workspace</label>
          <select
            class="in"
            id="wz-ws"
            onChange={event => {
              choose(event.currentTarget.value);
            }}
          >
            {workspaces.map(workspace => (
              <option key={workspace.id} value={workspace.id} selected={workspace.id === chosen}>
                {workspace.name}
              </option>
            ))}
          </select>
        </>
      )}
      <label htmlFor="wz-path">Location</label>
      <input
        class="in mono"
        id="wz-path"
        autocomplete="off"
        spellcheck={false}
        value={path}
        placeholder={folder}
        onInput={event => {
          typed('path', event.currentTarget.value);
        }}
      />
      <label htmlFor="wz-branch">Branch</label>
      <input
        class="in mono"
        id="wz-branch"
        autocomplete="off"
        spellcheck={false}
        value={branch}
        placeholder="main"
        disabled={fixed}
        title={fixed ? 'A copy of an example is on the branch the example is on' : undefined}
        onInput={event => {
          typed('branch', event.currentTarget.value);
        }}
      />
    </div>
    <div class="wz-sum">
      <h4>
        {ico(icon)}
        {summary}
      </h4>
      {asked.map(([title, labels]) => (
        <div class="wz-ans">
          <span>{title}</span>
          <span>
            {labels.map(label => (
              <span class="chip">{label}</span>
            ))}
          </span>
        </div>
      ))}
    </div>
  </>
);
