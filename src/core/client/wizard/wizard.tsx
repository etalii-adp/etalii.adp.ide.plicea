/* What the New Project wizard looks like: its frame, the list of its steps, and what each step asks. What a click or a
   key does is handed to it by wizard.ts. */
import type { ComponentChild, VNode } from 'preact';
import { ico } from '../common/symbols';
import type {
  ProjectExampleInfo,
  RecipeAreaInfo,
  RecipeInfo,
  SolutionSizeInfo,
  WizardQuestionInfo,
  WorkspaceInfo,
} from '../../storage';
import { plural } from '../../storage/text';
import { type Level, type Drawn, useSteps } from './wizard-shared';

/* the steps at the side: the one the wizard is at, the ones that are done, and the ones that cannot be gone to yet.
   skipped says the project is made as a copy of an example, which the steps between the first and the last two (its
   name, and where its repository goes) ask nothing about. */
const Steps = (props: {
  labels: readonly string[];
  step: number;
  reached: number;
  sized: boolean;
  skipped: boolean;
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
  skipped: boolean;
  /* whether nothing keeps the project from being made now */
  creates: boolean;
  /* the name, where the step asks it beside its title: the first */
  named: ComponentChild;
  /* what would be made now, under the steps */
  summary: ComponentChild;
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
      {summary}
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
}: {
  name: string;
  made: string;
  place: string;
  repository: string;
  stops: ReadonlyArray<{ step: 'size' | 'name' | 'repository'; why: string }>;
  go: (stop: { step: 'size' | 'name' | 'repository'; why: string }) => void;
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
}: {
  sizes: readonly SolutionSizeInfo[];
  sizeId: string;
  choose: (id: string, again: boolean) => void;
  press: (id: string, key: string) => boolean;
}): VNode => (
  <div class="wz-sizes" role="radiogroup" aria-label="Kind of solution">
    {sizes.map(size => (
      <button
        type="button"
        class={'wz-size' + (size.id === sizeId ? ' on' : '')}
        role="radio"
        aria-checked={size.id === sizeId}
        data-size={size.id}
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
          <span class="wz-scale" title={`Size ${size.scale} of ${sizes.length}`}>
            {sizes.map((_, i) => (
              <i class={i < size.scale ? 'on' : undefined}></i>
            ))}
          </span>
        </span>
        <b>{size.label}</b>
        <small>{size.about}</small>
        <span class="wz-parts">
          {size.parts.map(part => (
            <span class="chip">{part}</span>
          ))}
        </span>
      </button>
    ))}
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
}: {
  examples: readonly ProjectExampleInfo[];
  exampleId: string;
  choose: (id: string, again: boolean) => void;
  press: (id: string, key: string) => boolean;
  /* whether a project with nothing in it is what is made, and the click that chooses it, with whether it was a second */
  empty: boolean;
  chooseEmpty: (again: boolean) => void;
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
            title={example.about}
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
              <b>{example.name}</b>
              <small>{example.about}</small>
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

/* the questions of a step, each with the options that can be chosen together */
export const Questions = ({
  asked,
  chosen,
  toggle,
}: {
  asked: readonly WizardQuestionInfo[];
  chosen: ReadonlySet<string>;
  toggle: (optionId: string) => void;
}): VNode => (
  <>
    {asked.map(question => (
      <fieldset class="wz-q">
        <legend>
          <b>{question.title}</b>
          <small>{question.about}</small>
        </legend>
        <div class="wz-opts">
          {question.options.map(option => (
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
          ))}
        </div>
      </fieldset>
    ))}
  </>
);

const Rows = ({ list, depth }: { list: readonly Level[]; depth: number }): VNode => (
  <>
    {list.map(level => (
      <>
        <div class="wz-row" style={`--d:${depth}`}>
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

/* the recipes that are offered, area by area, beside the hierarchy the ones that are kept make */
export const Recipes = ({
  areas,
  offered,
  aside,
  kept,
  tree,
  name,
  root,
  brief,
  toggle,
  all,
}: {
  areas: readonly RecipeAreaInfo[];
  offered: readonly RecipeInfo[];
  aside: ReadonlySet<string>;
  kept: number;
  tree: readonly Level[];
  name: string;
  root: Drawn;
  /* none where no tool of the build writes a brief */
  brief: (Drawn & { name: string }) | undefined;
  toggle: (recipeId: string) => void;
  all: (kept: boolean) => void;
}): VNode => (
  <div class="wz-two">
    <div class="wz-recs">
      <div class="wz-all">
        <span>
          {plural(kept, 'recipe')} of {offered.length}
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
      {areas.map(area => {
        const mine = offered.filter(recipe => recipe.area === area.name);
        return mine.length ? (
          <>
            <h4>
              {ico(area.icon)}
              {area.name}
            </h4>
            {mine.map(recipe => {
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
        ) : (
          ''
        );
      })}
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
