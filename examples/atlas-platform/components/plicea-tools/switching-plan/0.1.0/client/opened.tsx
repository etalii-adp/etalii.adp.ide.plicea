/* What the page of Switching plan looks like. What it works out is in opened.ts. */
import type { VNode } from 'preact';
import type { Shown } from '../../../../../core/client/portal/tool/kit';
import type { ToolDocument } from '../document';
import { addStep, setStep } from '../model/edits';
import { viewWith } from './opened';

export const View = ({ doc, picked, pick, change, locked }: Shown<ToolDocument>): VNode => (
  <div class="tool switching-plan">
    <div class="switching-plan-page">
      {doc?.steps.map((step, at) => (
        <div key={step.id} class={'switching-plan-step' + (picked === step.id ? ' on' : '')}>
          <input
            type="checkbox"
            aria-label={step.name + ' is done'}
            checked={!!step.done}
            disabled={locked}
            onChange={() =>
              void change(now => {
                setStep(now, step.id, { done: !step.done });
              })
            }
          />
          <button
            type="button"
            aria-pressed={picked === step.id}
            onClick={() => {
              pick(step.id);
            }}
          >
            <b>{at + 1 + '. ' + step.name}</b>
            {step.place ? <em>{step.place}</em> : null}
            {step.about ? <span>{step.about}</span> : null}
          </button>
        </div>
      ))}
      {doc?.steps.length ? null : <p class="switching-plan-none">There is nothing here yet.</p>}
      <button
        type="button"
        class="btn"
        disabled={locked}
        onClick={() =>
          void change(now => {
            addStep(now, 'New step');
          })
        }
      >
        Add Step
      </button>
    </div>
  </div>
);
export const view = viewWith({ View });
