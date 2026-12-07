/* What the New Project wizard looks like: its frame, the list of its steps, and what each step asks. What a click or a
   key does is handed to it by wizard.ts. */
import type { ComponentChild, VNode } from 'preact';
import { ico } from '../common/icons.tsx';
import type {
  HostingServiceInfo,
  ProjectExampleInfo,
  RecipeAreaInfo,
  RecipeInfo,
  SolutionSizeInfo,
  WizardQuestionInfo,
  WorkspaceInfo,
} from '../../storage';
import { plural } from '../../storage/text';

/* one line of the hierarchy a project would start with */
export interface Level {
  name: string;
  kind: string;
  icon: string;
  colour: string;
  children: Level[];
}
/* an icon and the colour it is drawn in */
interface Drawn {
  icon: string;
  colour: string;
}

/* the steps at the side: the one the wizard is at, the ones that are done, and the ones that cannot be gone to yet.
   skipped says the project is made as a copy of an example, which the steps between the first and the last two (its
   name, and where its repository goes) ask nothing about. */
const Steps = ({
  labels,
  step,
  reached,
  sized,
  skipped,
  go,
}: {
  labels: readonly string[];
  step: number;
  reached: number;
  sized: boolean;
  skipped: boolean;
  go: (step: number) => void;
}): VNode => {
  /* a step a copy of an example asks nothing in */
  const asksNothing = (i: number): boolean => skipped && i > 0 && i < labels.length - 2;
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
            onClick={() => go(i)}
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
  title: string;
  about: string;
  at: string;
  body: ComponentChild;
  note: string;
  busy: boolean;
  on: { close: () => void; back: () => void; step: (step: number) => void; next: () => void };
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
    </aside>
    <div class="wz-main">
      <div class="wz-page">
        <header>
          <h3 id="wz-t">{title}</h3>
          <p>{about}</p>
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
        <button class="btn pri" data-next="" disabled={busy || !sized}>
          {step < labels.length - 1 ? 'Next' : busy ? 'Creating…' : 'Create Project'}
        </button>
      </footer>
    </div>
  </form>
);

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
        onClick={event => choose(size.id, event.detail > 1)}
        onKeyDown={event => {
          if (press(size.id, event.key)) event.preventDefault();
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
}: {
  examples: readonly ProjectExampleInfo[];
  exampleId: string;
  choose: (id: string, again: boolean) => void;
  press: (id: string, key: string) => boolean;
}): VNode | null =>
  examples.length ? (
    <section class="wz-exs">
      <h4>
        Or start from an example <span>A copy of a whole project, to look around in and to change.</span>
      </h4>
      <div class="wz-sizes" role="radiogroup" aria-label="Example">
        {examples.map(example => (
          <button
            type="button"
            class={'wz-ex' + (example.id === exampleId ? ' on' : '')}
            role="radio"
            aria-checked={example.id === exampleId}
            data-example={example.id}
            onClick={event => choose(example.id, event.detail > 1)}
            onKeyDown={event => {
              if (press(example.id, event.key)) event.preventDefault();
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
  ) : null;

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
              onClick={() => toggle(option.id)}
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
  brief: Drawn & { name: string };
  toggle: (recipeId: string) => void;
  all: (kept: boolean) => void;
}): VNode => (
  <div class="wz-two">
    <div class="wz-recs">
      <div class="wz-all">
        <span>
          {plural(kept, 'recipe')} of {offered.length}
        </span>
        <button type="button" data-all="1" onClick={() => all(true)}>
          Select all
        </button>
        <button type="button" data-all="" onClick={() => all(false)}>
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
                  onClick={() => toggle(recipe.id)}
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
      <div class="wz-row" style="--d:1">
        {ico(brief.icon, 'c-' + brief.colour)}
        <span>{brief.name}</span>
      </div>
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
  asked: readonly (readonly [title: string, labels: readonly string[]])[];
  typed: (field: 'name' | 'path' | 'branch', value: string) => void;
}): VNode => (
  <>
    <div class="wz-form">
      <label for="wz-name">Name</label>
      <input
        class="in"
        id="wz-name"
        maxlength={60}
        autocomplete="off"
        spellcheck={false}
        value={name}
        aria-invalid={refused ? 'true' : undefined}
        aria-describedby={refused ? 'wz-err' : undefined}
        onInput={event => typed('name', event.currentTarget.value)}
      />
      <p class="wz-err" id="wz-err" role="alert" hidden={!refused}>
        {refused}
      </p>
      {workspaces.length > 1 && (
        <>
          <label for="wz-ws">Workspace</label>
          <select class="in" id="wz-ws" onChange={event => choose(event.currentTarget.value)}>
            {workspaces.map(workspace => (
              <option key={workspace.id} value={workspace.id} selected={workspace.id === chosen}>
                {workspace.name}
              </option>
            ))}
          </select>
        </>
      )}
      <label for="wz-path">Location</label>
      <input
        class="in mono"
        id="wz-path"
        autocomplete="off"
        spellcheck={false}
        value={path}
        placeholder={folder}
        onInput={event => typed('path', event.currentTarget.value)}
      />
      <label for="wz-branch">Branch</label>
      <input
        class="in mono"
        id="wz-branch"
        autocomplete="off"
        spellcheck={false}
        value={branch}
        placeholder="main"
        disabled={fixed}
        title={fixed ? 'A copy of an example is on the branch the example is on' : undefined}
        onInput={event => typed('branch', event.currentTarget.value)}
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

/* the label of a field a hosting service asks */
const FIELDS: Record<string, string> = {
  owner: 'Owner',
  organization: 'Organization',
  project: 'Project',
  namespace: 'Namespace',
  workspace: 'Workspace',
  name: 'Repository',
};
/* Where the project's repository goes (spec 106): a hosting service with what its address needs, another address, or
   not now. The address that is written is shown and can be changed; a service's page for a new repository opens in a
   new tab, with the name to type there where its address takes none. Where the folder's repository goes somewhere
   already, that is said, and nothing is asked. */
export const Repository = ({
  services,
  choice,
  fields,
  address,
  newPage,
  nameToType,
  refused,
  choose,
  field,
  typedAddress,
}: {
  services: readonly HostingServiceInfo[];
  /* a service's id, other or none */
  choice: string;
  fields: Readonly<Record<string, string>>;
  address: string;
  newPage: string;
  nameToType: string;
  refused: string;
  choose: (choice: string) => void;
  field: (name: string, value: string) => void;
  typedAddress: (value: string) => void;
}): VNode => {
  const service = services.find(one => one.id === choice);
  const choices = [
    ...services.map(one => ({ id: one.id, label: one.name, about: `A repository at ${one.name}` })),
    { id: 'other', label: 'Another address', about: 'Any address git pushes to' },
    { id: 'none', label: 'Not now', about: 'Commits stay here until a remote is defined' },
  ];
  return (
    <>
      <div class="wz-sizes wz-hosts" role="radiogroup" aria-label="Where the repository goes">
        {choices.map(one => (
          <button
            type="button"
            class={'wz-ex' + (one.id === choice ? ' on' : '')}
            role="radio"
            aria-checked={one.id === choice ? 'true' : 'false'}
            data-host={one.id}
            onClick={() => choose(one.id)}
          >
            <span class="wz-ext">
              <b>{one.label}</b>
              <small>{one.about}</small>
            </span>
          </button>
        ))}
      </div>
      {choice === 'none' ? (
        ''
      ) : (
        <div class="wz-form wz-remote">
          {(service?.asks ?? []).map(name => (
            <>
              <label for={`wz-f-${name}`}>{FIELDS[name] ?? name}</label>
              <input
                class="in mono"
                id={`wz-f-${name}`}
                autocomplete="off"
                spellcheck={false}
                value={fields[name] ?? ''}
                onInput={event => field(name, event.currentTarget.value)}
              />
            </>
          ))}
          <label for="wz-remote">Address</label>
          <input
            class="in mono"
            id="wz-remote"
            autocomplete="off"
            spellcheck={false}
            value={address}
            placeholder="https://example.org/team/repository.git"
            aria-invalid={refused ? 'true' : undefined}
            aria-describedby={refused ? 'wz-rerr' : undefined}
            onInput={event => typedAddress(event.currentTarget.value)}
          />
          <p class="wz-err" id="wz-rerr" role="alert" hidden={!refused}>
            {refused}
          </p>
          {service ? (
            <p class="wz-new">
              <a href={newPage} target="_blank" rel="noopener noreferrer" data-new-repository="">
                {`Create the repository on ${service.name}`}
              </a>
              {nameToType ? ` and name it ${nameToType}` : ''}
              {'. Its address goes in as origin; the first push sends the branch there.'}
            </p>
          ) : (
            ''
          )}
        </div>
      )}
    </>
  );
};
