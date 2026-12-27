/* The questions of the wizard and the recipes that fit the answers. */
import type { AreaLine, QuestionLine } from './wizard-answers';
import type { RecipeAreaInfo, RecipeInfo, WizardQuestionInfo } from '../../storage';
import type { VNode } from 'preact';
import { NoMatch, Search } from './examples.tsx';
import { Box } from './wizard-steps.tsx';
import type { Drawn, Level } from './wizard-shared';
import { ico } from '../common/symbols';
import { plural } from '../../storage/text';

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
