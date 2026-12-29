/* One task of a feature, one stage and one card, as they look. */
import type { ComponentChildren, VNode } from 'preact';
import { type Known, MARKS, useBar, useCard, useMarks, useReading, useTaskRow } from './use-spec-kit-view';
import { type Feature, STAGES, type Stage, TABS, resolved } from '../format/project';
import { Markdown } from '../../../../../base/library-markdown/0.0.1/client/public';
import type { Task } from '../format/tasks';

/* How far a feature is, as a bar. */
export function Bar(props: { done: number; all: number; small?: boolean }): VNode {
  const { share } = useBar(props);

  return (
    <span
      class={'sk-bar' + (props.small ? ' small' : '')}
      role="progressbar"
      aria-valuenow={share}
      aria-valuemin={0}
      aria-valuemax={100}
      title={`${props.done} of ${props.all} tasks done`}
    >
      <span style={{ width: share + '%' }} />
    </span>
  );
}

export const StageChip = (props: { stage: Stage }): VNode => (
  <span class={'sk-stage sk-' + props.stage} data-stage={props.stage}>
    {STAGES[props.stage]}
  </span>
);

function Marks(props: { feature: Feature }): VNode {
  const { has } = useMarks(props);

  return (
    <span class="sk-marks">
      {TABS.filter(tab => MARKS[tab]).map(tab => (
        <span key={tab} class={has.has(tab) ? 'on' : ''} title={(has.has(tab) ? '' : 'No ') + tab}>
          {MARKS[tab]}
        </span>
      ))}
    </span>
  );
}

/* A card of the overview. */
export function Card(props: { known: Known; open: () => void }): VNode {
  const { known } = useCard(props);

  return (
    <button class="sk-card" data-feature={known.feature.folder} onClick={props.open}>
      <span class="sk-card-top">
        <span class="sk-num">#{known.feature.number}</span>
        <StageChip stage={known.stage} />
      </span>
      <span class="sk-card-name">{known.title}</span>
      {/* what a feature is at sits at the foot of its card, so the marks, the progress and the step line up across
          the cards of a row however long their names are */}
      <span class="sk-card-meta">
        {known.companion ? (
          <span class="sk-card-step" title="As the Spec Kit Companion recorded it">
            {[known.companion.step, known.companion.status].filter(Boolean).join(' · ')}
          </span>
        ) : (
          ''
        )}
        <span class="sk-card-foot">
          <Marks feature={known.feature} />
          {known.all ? (
            <span class="sk-card-tasks">
              <Bar done={known.done} all={known.all} small />
              <span class="sk-card-count">
                {known.done}/{known.all}
              </span>
            </span>
          ) : (
            ''
          )}
        </span>
      </span>
    </button>
  );
}

/* a document read in place: its table of contents beside it, and links that open documents of the project */
export function Reading(props: {
  text: string;
  path: string;
  follow: (path: string | undefined, address: string) => void;
}): VNode {
  const { tree, headings } = useReading(props);

  return (
    <div class="sk-reading">
      {headings.length > 1 ? (
        <nav class="sk-toc" aria-label="Contents">
          {headings.map(one => (
            <a
              key={one.id}
              class={'d' + one.depth}
              href={'#' + one.id}
              onClick={(event: MouseEvent) => {
                event.preventDefault();
                (event.currentTarget as HTMLElement)
                  .closest('.sk-reading')
                  ?.querySelector('#' + CSS.escape(one.id))
                  ?.scrollIntoView({ block: 'start' });
              }}
            >
              {one.text}
            </a>
          ))}
        </nav>
      ) : (
        ''
      )}
      <Markdown
        tree={tree}
        follow={address => {
          props.follow(resolved(props.path, address), address);
        }}
      />
    </div>
  );
}

/* a file shown as its text, highlighted, with a line marked */
export function Source(props: { text: string; line?: number | undefined; highlight: (text: string) => string }): VNode {
  return (
    <pre class="sk-source">
      {props.text.split('\n').map((line, at) => (
        <div
          key={at}
          class={at === props.line ? 'sk-line on' : 'sk-line'}
          ref={at === props.line ? one => one?.scrollIntoView({ block: 'center' }) : null}
          dangerouslySetInnerHTML={{ __html: props.highlight(line.replace(/\r$/, '')) || ' ' }}
        />
      ))}
    </pre>
  );
}

/* a task as a row: its box, its id and marks, its text and the files it names */
export function TaskRow(props: {
  task: Task;
  selected: boolean;
  locked: string | null;
  select: (event: MouseEvent) => void;
  tick: (done: boolean) => void;
  menu: (event: MouseEvent) => void;
}): VNode {
  const { task } = useTaskRow(props);

  return (
    <div
      class={'sk-task' + (props.selected ? ' sel' : '') + (task.done ? ' done' : '')}
      data-task={task.id}
      role="row"
      tabIndex={-1}
      aria-selected={props.selected}
      onClick={props.select}
      onContextMenu={props.menu}
    >
      <input
        type="checkbox"
        checked={task.done}
        disabled={!!props.locked}
        title={props.locked ?? (task.done ? 'Done: untick it' : 'Open: tick it when it is done')}
        aria-label={task.done ? 'Done' : 'Open'}
        onClick={(event: MouseEvent) => {
          event.stopPropagation();
          event.preventDefault();
          props.tick(!task.done);
        }}
      />
      <span class="sk-id">{task.id}</span>
      {task.parallel ? (
        <span class="sk-badge" title="Can be done beside the other tasks of its phase">
          P
        </span>
      ) : (
        ''
      )}
      {task.story ? <span class="sk-badge story">{task.story}</span> : ''}
      <span class="sk-task-text">{withCode(task.text)}</span>
    </div>
  );
}

/* a text with its back-quoted parts shown as code */
const withCode = (text: string): ComponentChildren =>
  text
    .split(/(`[^`]+`)/)
    .map((part, at) =>
      part.startsWith('`') && part.endsWith('`') && part.length > 1 ? <code key={at}>{part.slice(1, -1)}</code> : part,
    );
