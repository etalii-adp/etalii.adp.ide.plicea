/* What a workflow looks like: at the left a card of what starts it, with a row for each event, and to its right a card
   for each job, with a row for each of its steps. A job stands to the right of the jobs it waits for, with a line from
   each. A job that runs over a matrix is drawn as a pile.

   A click selects an event, a job, a step or a line, Shift or Ctrl adds it, and a frame drawn on the empty canvas selects
   what it touches. A step is dragged to another place or another job. A line drawn from the dot at the right of a job,
   or from anywhere on it with the way Relation, lets the job it ends on wait for it. F2 or a double click renames in
   place, the arrows walk from one to the next, Alt+Shift with Up or Down moves a step, and Delete takes what is
   selected away. The foot of a card adds an event or a step. What GitHub would refuse is listed in the Problems and
   marked where it is.

   While the workflow is shared with others (spec 102), their pointers and what they marked show on it, with the row of
   who takes part at the bottom. Everything this draws is worked out in opened.ts (useWorkflow). */
import type { ComponentChildren, VNode } from 'preact';
import {
  Arrow,
  keyScope,
  LevelHead,
  Nothing,
  PointerMark,
  PresenceRow,
  SelectionFrame,
  Surface,
} from '../../../../../../core/client/common/tool/kit';
import { ico } from '../../../../../ide/ide-symbols/0.0.1/client/public';
import { ItemLabel } from '../../../../../ide/ide-links/0.0.1/client/public';
import { eventLabel } from '../format/events';
import { jobElement, needElement, stepElement, triggerElement, WORKFLOW } from '../format/workflow';
import { CARD, type Card } from './layout';
import { iconOfStep, underJob } from './added-from';
import { useWorkflow } from './use-workflow';
import { viewWith, type WorkflowShown } from './opened';
import { iconOfEvent } from './ways';

type Canvas = ReturnType<typeof useWorkflow>;

/* the name of something, typed in place */
const NameField = ({ canvas, element }: { canvas: Canvas; element: string }): VNode => (
  <input
    class="gha-edit"
    /* the name it starts with, not a value it is held to: the canvas is drawn again whenever another person changes
       something */
    defaultValue={canvas.nameOf(element)}
    aria-label="Name"
    onPointerDown={event => {
      event.stopPropagation();
    }}
    onKeyDown={event => {
      event.stopPropagation();
      if (event.key === 'Enter') {
        event.preventDefault();
        canvas.typedIn(element, event.currentTarget.value);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        canvas.stopTyping();
      }
    }}
    onBlur={event => {
      if (canvas.renamingNow.current === element) {
        canvas.typedIn(element, event.currentTarget.value);
      }
    }}
  />
);

/* what every part of a card says of itself: whether it is selected and what is wrong with it */
const marksOf = (canvas: Canvas, element: string): string => {
  const finding = canvas.findingOf.get(element);
  return (canvas.selecting.on(element) ? ' on' : '') + (finding ? ` gha-${finding.severity}` : '');
};

const Head = ({
  canvas,
  element,
  icon,
  under,
  title,
  locked,
  job,
  children,
}: {
  canvas: Canvas;
  element: string;
  icon: string;
  under: string;
  title: string;
  locked: boolean;
  job?: string;
  children: ComponentChildren;
}): VNode => (
  <div class={'gha-head' + marksOf(canvas, element)} style={`height:${CARD.head}px`}>
    {canvas.renaming === element ? (
      <NameField canvas={canvas} element={element} />
    ) : (
      <button
        class="gha-press"
        data-el={element}
        title={canvas.findingOf.get(element)?.message ?? title}
        onPointerDown={canvas.press(element, job)}
        onDblClick={() => {
          if (!locked) {
            canvas.rename(element);
          }
        }}
      >
        {ico(icon)}
        <span class="gha-names">
          <span class="gha-name">{children}</span>
          <span class="gha-under">{under}</span>
        </span>
      </button>
    )}
  </div>
);

const Foot = ({ says, add }: { says: string; add: (event: MouseEvent) => void }): VNode => (
  <button
    class="gha-foot"
    style={`height:${CARD.foot}px`}
    onPointerDown={event => {
      event.stopPropagation();
    }}
    onClick={add}
  >
    {ico('plus')}
    {says}
  </button>
);

const placed = (card: Card): string => `left:${card.x}px;top:${card.y}px;width:${CARD.width}px;height:${card.height}px`;

/* what starts the workflow */
const StartCard = ({ canvas, props }: { canvas: Canvas; props: WorkflowShown }): VNode => {
  const { workflow, laid } = canvas;
  return (
    <div class="gha-card gha-start" style={placed(laid.start)}>
      <Head
        canvas={canvas}
        element={WORKFLOW}
        icon="flow"
        under={workflow.permissions ? `Starts on · may ${workflow.permissions}` : 'Starts on'}
        title={workflow.name || props.item.name}
        locked={props.locked}
      >
        {workflow.name || props.item.name}
      </Head>
      {workflow.triggers.map(({ event, detail }) => {
        const element = triggerElement(event);
        return (
          <button
            key={event}
            class={'gha-row' + marksOf(canvas, element)}
            data-el={element}
            style={`height:${CARD.row}px`}
            title={canvas.findingOf.get(element)?.message ?? [eventLabel(event), detail].filter(Boolean).join(': ')}
            onPointerDown={canvas.press(element)}
          >
            {ico(iconOfEvent(event))}
            <span class="gha-name">{eventLabel(event)}</span>
            <span class="gha-detail">{detail}</span>
          </button>
        );
      })}
      {props.locked ? null : <Foot says="Add Event" add={canvas.addEvent} />}
    </div>
  );
};

const JobCard = ({ canvas, card, props }: { canvas: Canvas; card: Card; props: WorkflowShown }): VNode | null => {
  const { job } = card;
  if (!job) {
    return null;
  }
  const { host, item, locked } = props;
  const link = canvas.workflow.links.get(job.id) ?? `@${job.id}`;
  const dragged = canvas.dragging?.element;
  return (
    <div
      class={
        'gha-card gha-job' +
        (job.matrix ? ' gha-pile' : '') +
        (dragged?.startsWith(`s.${job.id}.`) ? ' gha-lifted' : '')
      }
      data-job={job.id}
      data-item={link}
      style={placed(card)}
    >
      <Head
        canvas={canvas}
        element={jobElement(job.id)}
        icon={job.uses ? 'external' : 'server'}
        under={underJob(job)}
        title={job.if ? `${job.title}, only if ${job.if}` : job.title}
        locked={locked}
        job={job.id}
      >
        <ItemLabel host={host} item={item} linkKey={link} name={job.title} />
      </Head>
      {job.if ? <span class="gha-if gha-if-job">if</span> : null}
      {job.uses ? (
        <div class="gha-row gha-calls" style={`height:${CARD.row}px`} title={job.uses}>
          {ico('flow')}
          <span class="gha-name">{job.uses.replace(/^.*\.github\/workflows\//, '')}</span>
        </div>
      ) : null}
      {job.steps.map(step => {
        const element = stepElement(job.id, step.at);
        const moved = dragged === element && canvas.dragging;
        return canvas.renaming === element ? (
          <div key={step.at} class="gha-row" style={`height:${CARD.row}px`}>
            <NameField canvas={canvas} element={element} />
          </div>
        ) : (
          <button
            key={step.at}
            class={'gha-row gha-step' + marksOf(canvas, element) + (moved ? ' gha-dragged' : '')}
            data-el={element}
            style={`height:${CARD.row}px` + (moved ? `;translate:${moved.dx}px ${moved.dy}px` : '')}
            title={
              canvas.findingOf.get(element)?.message ??
              [step.uses || step.run.trimEnd(), step.if && `Only if ${step.if}`].filter(Boolean).join('\n')
            }
            onPointerDown={canvas.press(element, job.id, step)}
            onDblClick={() => {
              if (!locked) {
                canvas.rename(element);
              }
            }}
          >
            {ico(iconOfStep(step))}
            <span class="gha-name">{step.title}</span>
            {step.if ? <span class="gha-if">if</span> : null}
          </button>
        );
      })}
      {locked || job.uses ? null : <Foot says="Add Step" add={canvas.addStepTo(job.id)} />}
      {locked ? null : (
        <span
          class="gha-port"
          title="Drag to another job to let it wait for this one"
          style={`top:${CARD.head / 2}px`}
          onPointerDown={event => {
            canvas.connect(event, job.id);
          }}
        />
      )}
    </div>
  );
};

export const WorkflowCanvas = (props: WorkflowShown): VNode => {
  const { item, locked, up } = props;
  const canvas = useWorkflow(props);
  const { workflow, laid, selecting, others, shared } = canvas;
  if (workflow.broken !== undefined) {
    return (
      <Nothing
        says={`This file cannot be shown on a canvas. ${workflow.broken} Correct it as text, with the button Text at the top right.`}
      >
        <LevelHead up={up} />
      </Nothing>
    );
  }
  return (
    <div
      class="tool"
      ref={keyScope(canvas.keys)}
      onPointerEnter={() => {
        canvas.held.over(true);
      }}
      onPointerLeave={() => {
        canvas.held.over(false);
      }}
    >
      <div
        class="tbody"
        role="presentation"
        onPointerDown={canvas.unfollow}
        onPointerUp={canvas.looked}
        onWheel={canvas.looked}
        onClick={canvas.looked}
      >
        <LevelHead up={up} />
        <Surface
          of={item.id}
          unpick={() => {
            props.pick('');
          }}
          band={
            locked
              ? undefined
              : (elements, adds) => {
                  selecting.band(elements, adds);
                }
          }
          menu={canvas.menu}
        >
          <div
            class={'dg gha' + (canvas.relating ? ' relating' : '')}
            ref={canvas.plane}
            style={`width:${laid.width + (laid.cards.length ? 0 : CARD.width + CARD.across)}px;height:${laid.height}px`}
            onPointerMove={canvas.pointed}
            onPointerLeave={canvas.away}
            onPointerDownCapture={canvas.clearRefused}
          >
            <svg>
              <Arrow />
              {laid.lines.map(line => {
                const element = line.need === undefined ? undefined : needElement(line.job, line.need);
                const on = element !== undefined && selecting.on(element);
                return (
                  <g key={`${line.job} ${line.need ?? ''}`} class={'gha-line' + (on ? ' on' : '')}>
                    <path class="gha-drawn" marker-end={on ? 'url(#ar-on)' : 'url(#ar)'} d={line.d} />
                    {element === undefined ? null : (
                      <path class="gha-hit" data-el={element} d={line.d} onPointerDown={canvas.press(element)} />
                    )}
                  </g>
                );
              })}
              {canvas.band ? <path class="band" marker-end="url(#ar-on)" d={canvas.band} /> : null}
            </svg>
            <StartCard canvas={canvas} props={props} />
            {laid.cards.map(card => (
              <JobCard key={card.job?.id} canvas={canvas} card={card} props={props} />
            ))}
            {laid.cards.length || locked ? null : (
              <button
                class="gha-first"
                style={`left:${laid.start.x + CARD.width + CARD.across}px;top:${laid.start.y}px;width:${CARD.width}px`}
                onPointerDown={event => {
                  event.stopPropagation();
                }}
                onClick={canvas.addFirst}
              >
                {ico('plus')}
                Add the First Job
              </button>
            )}
            {canvas.landing ? (
              <div
                class="gha-landing"
                style={`left:${canvas.landing.x}px;top:${canvas.landing.y}px;width:${CARD.width}px`}
              />
            ) : null}
            {canvas.refused ? <div class="gha-refused">{canvas.refused}</div> : null}
            {shared ? (
              <svg class="gha-others" id="co-others">
                {others.map(who => {
                  const box = who.selection.map(canvas.boxOf).find(found => found);
                  return box ? <SelectionFrame who={who} box={box} k={1} /> : null;
                })}
                {others.map(who => (
                  <PointerMark who={who} k={1} />
                ))}
              </svg>
            ) : null}
          </div>
        </Surface>
        {shared ? <PresenceRow presence={shared} follow={canvas.follow} /> : null}
      </div>
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ WorkflowCanvas });
