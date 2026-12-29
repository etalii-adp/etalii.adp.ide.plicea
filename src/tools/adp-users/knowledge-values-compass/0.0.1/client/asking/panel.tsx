/* The panel above a values compass: the questions, two values at a time, and after them the most valued, thought
   through as virtues. */
import type { ComponentChildren, VNode } from 'preact';
import { ico } from '../../../../../ide/ide-symbols/0.0.1/client/public';
import type { DeepReadonly } from '../../../../../../core/platform/shapes';
import type { CompassValue } from '../../document';
import { REFLECT, type CompassText } from '../../disk/values';
import { nameOf } from '../../format/operations';
import { type Contradiction, type Pair, contradictionSaid } from '../../format/standing';
import { ANSWERS, type Answer } from './answers';
import type { Drawing } from '../drawing';
import { QUESTIONS, askHowMuch, reflectOn, useWritten } from './panel';

const Head = ({
  of,
  title,
  tools,
  children,
}: {
  of: Drawing;
  title: string;
  tools?: ComponentChildren;
  children?: ComponentChildren;
}): VNode => (
  <header>
    <h2>{title}</h2>
    {children}
    <span class="vc-tools">
      {tools}
      <button
        type="button"
        class="ib"
        aria-label="Close"
        title="Close"
        onClick={() => {
          of.state.show('none');
        }}
      >
        {ico('x')}
      </button>
    </span>
  </header>
);
const Again = ({ of, pair, says }: { of: Drawing; pair: Pair; says: string }): VNode => (
  <button
    type="button"
    class="btn"
    onClick={() => {
      of.state.ask(pair);
    }}
  >
    {says}
  </button>
);

/* the answers between the two names, for a compass that asks by how much */
const DEGREE: Readonly<Partial<Record<Answer, string>>> = {
  much: 'Much more',
  more: 'More',
  equal: 'As much',
  less: 'More',
  muchLess: 'Much more',
};
/* what is done with a question instead of answering it, and how it is asked */
const Steps = ({ of }: { of: Drawing }): VNode => {
  const { asking } = of.state;
  return (
    <>
      <label title="Asks how much more a value matters, and lets two matter as much">
        <input
          type="checkbox"
          checked={of.drawn.doc.scale === 'degrees'}
          onChange={event => {
            askHowMuch(of, event.currentTarget.checked);
          }}
        />
        Say how much
      </label>
      <button type="button" class="btn" disabled={!asking.back} onClick={asking.back ?? undefined}>
        Back
      </button>
      {asking.pair ? (
        <button type="button" class="btn" onClick={asking.skip}>
          Skip
        </button>
      ) : (
        ''
      )}
    </>
  );
};
const Question = ({ of, pair }: { of: Drawing; pair: Pair }): VNode => {
  const { drawn, state } = of;
  const { doc, progress } = drawn;
  const { asking } = state;
  const [left, right] = pair.map(id => nameOf(doc, id));
  const said = (given: Answer): string =>
    given === 'equal'
      ? `${left} and ${right} matter as much`
      : `${given === 'less' || given === 'muchLess' ? right : left} matters ${given === 'much' || given === 'muchLess' ? 'much ' : ''}more`;
  const button = (given: Answer, text: ComponentChildren, look: string): VNode => (
    <button
      key={given}
      type="button"
      class={`btn ${look}`}
      data-answer={given}
      title={said(given)}
      aria-label={said(given)}
      onClick={() => {
        asking.answer(given);
      }}
    >
      {text}
    </button>
  );
  return (
    <>
      <Head of={of} title="Which matters more to you?" tools={<Steps of={of} />}>
        <span class="vc-far">
          {asking.again ? 'Asked again' : `Comparison ${progress.all - progress.open.length + 1} of ${progress.all}`}
        </span>
        <progress max={progress.all} value={progress.answered} aria-label="Comparisons answered" />
      </Head>
      {doc.scale === 'degrees' ? (
        <div class="vc-degrees">
          <b>{left}</b>
          <div>{ANSWERS.degrees.map(one => button(one, DEGREE[one], one))}</div>
          <b>{right}</b>
        </div>
      ) : (
        <div class="vc-choice">
          {button('more', left, 'vc-pick')}
          <span>or</span>
          {button('less', right, 'vc-pick')}
        </div>
      )}
    </>
  );
};

/* what is left to do once every pair was asked */
const Done = ({ of }: { of: Drawing }): VNode => {
  const { drawn, state } = of;
  const { doc, progress, contradictions } = drawn;
  const few = doc.values.length < 2;
  const again = ({ comparisons }: Contradiction): Pair | undefined => {
    const last = comparisons.at(-1);
    return last && [last.to, last.from];
  };
  return (
    <>
      <Head
        of={of}
        title={few ? 'Add at least two values' : 'Every two values were compared'}
        tools={few ? undefined : <Steps of={of} />}
      />
      {few ? (
        <p>The Toolbox has common ones to start from, and a new one that you name yourself.</p>
      ) : (
        <p>
          {contradictions.length
            ? 'Some answers contradict each other. That can be, or you would answer one differently now:'
            : progress.skipped.length
              ? 'What you skipped counts for nothing until you answer it.'
              : 'Your answers agree with each other. Next, think the most valued through.'}
        </p>
      )}
      {contradictions.slice(0, 3).map(one => {
        const pair = again(one);
        return (
          <div class="vc-again" key={one.values.join(' ')}>
            <span>{contradictionSaid(doc, one)}</span>
            {pair ? <Again of={of} pair={pair} says="Compare Again" /> : ''}
          </div>
        );
      })}
      {few ? (
        ''
      ) : (
        <div class="vc-acts">
          {progress.skipped[0] ? (
            <Again of={of} pair={progress.skipped[0]} says={`Answer What Was Skipped (${progress.skipped.length})`} />
          ) : (
            ''
          )}
          <button
            type="button"
            class="btn pri"
            onClick={() => {
              state.show('reflect');
            }}
          >
            Reflect on the Most Valued
          </button>
        </div>
      )}
    </>
  );
};

const Compare = ({ of }: { of: Drawing }): VNode => (
  <section class="vc-panel" aria-label="Compare">
    {of.state.asking.pair ? <Question of={of} pair={of.state.asking.pair} /> : <Done of={of} />}
  </section>
);

const Written = ({
  of,
  value,
  what,
  label,
  hint,
}: {
  of: Drawing;
  value: DeepReadonly<CompassValue>;
  what: CompassText;
  label: string;
  hint: string;
}): VNode => {
  const written = useWritten(of, value, what);
  return (
    <label>
      {label}
      <textarea
        class="in"
        rows={2}
        name={what}
        placeholder={hint}
        value={written.text}
        onInput={event => {
          written.typing(event.currentTarget.value);
        }}
        onBlur={written.done}
      />
    </label>
  );
};
const Reflect = ({ of }: { of: Drawing }): VNode => {
  const { state, drawn } = of;
  const { doc, top, virtue } = drawn;
  const value = doc.values.find(one => one.id === virtue);
  if (!value) {
    return (
      <section class="vc-panel" aria-label="Reflect">
        <Head of={of} title="First compare your values" />
        <p>What matters most to you is known once you have compared some of them.</p>
        <div class="vc-acts">
          <button
            type="button"
            class="btn pri"
            onClick={() => {
              state.show('compare');
            }}
          >
            Compare Values
          </button>
        </div>
      </section>
    );
  }
  const at = top.indexOf(value.id);
  return (
    <section class="vc-panel" aria-label="Reflect">
      <Head
        of={of}
        title={value.name}
        tools={
          <>
            <button
              type="button"
              class="btn"
              disabled={at <= 0}
              onClick={() => {
                state.toVirtue(at - 1);
              }}
            >
              Previous
            </button>
            <button
              type="button"
              class="btn"
              disabled={at >= top.length - 1}
              onClick={() => {
                state.toVirtue(at + 1);
              }}
            >
              Next
            </button>
          </>
        }
      >
        <span class="vc-far">
          {at + 1} of the {top.length} most valued
        </span>
        <span class="vc-count">
          <button
            type="button"
            class="ib"
            aria-label="Reflect on fewer values"
            title="Reflect on fewer values; what was written stays"
            disabled={top.length <= REFLECT.least}
            onClick={() => {
              reflectOn(of, top.length - 1);
            }}
          >
            {ico('minus')}
          </button>
          <button
            type="button"
            class="ib"
            aria-label="Reflect on more values"
            title="Reflect on more values"
            disabled={top.length < doc.reflect || doc.reflect >= REFLECT.most || top.length >= doc.values.length}
            onClick={() => {
              reflectOn(of, top.length + 1);
            }}
          >
            {ico('plus')}
          </button>
        </span>
      </Head>
      <p>A value becomes a virtue between too little and too much of it.</p>
      <div class="vc-written">
        {QUESTIONS.map(([what, label, hint]) => (
          <Written key={`${value.id} ${what}`} of={of} value={value} what={what} label={label} hint={hint} />
        ))}
      </div>
    </section>
  );
};

export const PanelOf = ({ of }: { of: Drawing }): VNode | null => {
  const { panel } = of.state;
  return of.shown.locked || panel === 'none' ? null : panel === 'compare' ? <Compare of={of} /> : <Reflect of={of} />;
};
