/* What the wizard looks like: its steps, what was left and the summary. */
import type { ComponentChild, VNode } from 'preact';
import { useSteps } from './wizard-shared';
import { ico } from '../common/symbols';
import type { Stop } from './choices';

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

export const Box = ({ on }: { on: boolean }): VNode => <span class="wz-box">{on ? ico('check') : ''}</span>;
