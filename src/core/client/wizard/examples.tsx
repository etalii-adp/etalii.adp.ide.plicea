/* The examples and tools the wizard offers. */
import type { ProjectExampleInfo, WizardFieldInfo, WizardToolInfo } from '../../storage';
import type { ComponentChild, VNode } from 'preact';
import { type Point, pointing } from './wizard-shared';
import { ico } from '../portal/symbols';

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
            title={`${example.about}\n${example.parts.join(' · ')}`}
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
export const NoMatch = ({
  sought,
  what,
  seek,
}: {
  sought: string;
  what: string;
  seek: (text: string) => void;
}): VNode => (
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
