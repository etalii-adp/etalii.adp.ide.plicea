/* The Structured view of Settings > Tools (the feature "Tools view", Peter, 2026-12-22): a page below Tools for each
   category, which is what a person wants to do (Peter, 2026-12-26), with a field that finds its tools, filters, and the
   tools, each with what it does and its keywords, a click on which finds the tools of the category that share it. The rows
   themselves are the dialog's (dialog.tsx, SettingRowShown), so a tool can do here all it can in the Standard view. What it
   works out is structured.ts. */
import type { VNode } from 'preact';
import type { SettingRow, ToolGroup } from './use-fetch';
import { chipsOf, KIND_FILTERS, OTHER_FILTERS, useCategoryTools } from './structured';
import type { FoundBy } from './tool-words';

/* what a tool does and the words it is found by, under its name */
export const ToolSaid = ({
  by,
  sought,
  seek,
}: {
  by: FoundBy;
  sought: string;
  seek: (word: string) => void;
}): VNode => (
  <div class="st-said">
    {by.about ? <span>{by.about}</span> : ''}
    <span class="st-chips">
      {chipsOf(by, sought).map(({ word, hit }) => (
        <button
          type="button"
          class={'st-chip' + (hit ? ' hit' : '')}
          title={`Show the tools with "${word}"`}
          onClick={() => {
            seek(word);
          }}
        >
          {word}
        </button>
      ))}
    </span>
  </div>
);

/* The page of a category, the same for every one of them: what it is about, a field that finds its tools, the filters, and
   its tools. */
export const CategoryTools = (props: {
  category: ToolGroup;
  /* draws a row, with what is typed here and what a click on one of its words does */
  draw: (row: SettingRow, sought: string, seek: (word: string) => void) => VNode;
}): VNode => {
  const { category } = props;
  const { sought, seek, rows, narrowed, chosen, filter, clear } = useCategoryTools(props);

  return (
    <div class="st-structured" data-category={category.id}>
      <div class="st-category">
        <span>{category.about}</span>
        <span class="st-category-count">{`${String(category.on)} of ${String(category.rows.length)} on`}</span>
      </div>
      <input
        class="in"
        id="st-tools-q"
        type="search"
        autocomplete="off"
        data-1p-ignore
        data-lpignore="true"
        placeholder="Find a tool by its name, what it does or its files"
        aria-label={`Find a tool of ${category.name}`}
        value={sought}
        onInput={event => {
          seek(event.currentTarget.value);
        }}
      />
      <div class="st-filters" role="group" aria-label="Show only">
        {[...KIND_FILTERS, ...OTHER_FILTERS].map(([id, name]) => (
          <button
            type="button"
            class={'st-chip st-filter' + (chosen(id) ? ' hit' : '')}
            aria-pressed={chosen(id)}
            data-filter={id}
            onClick={() => {
              filter(id);
            }}
          >
            {name}
          </button>
        ))}
        {narrowed ? (
          <>
            <span class="st-found-count" role="status">
              {`${String(rows.length)} ${rows.length === 1 ? 'tool' : 'tools'}`}
            </span>
            <button type="button" class="st-chip st-clear" onClick={clear}>
              Show all
            </button>
          </>
        ) : (
          ''
        )}
      </div>
      {rows.length ? (
        <div>{rows.map(row => props.draw(row, sought, seek))}</div>
      ) : (
        <div class="hint">
          {`No tool of ${category.name} fits this. Try another word or fewer filters, or Search settings, which finds the tools of every category.`}
        </div>
      )}
    </div>
  );
};

/* What the page Tools itself keeps where each category has a page of its own: the rows that are no tool's. */
export const ToolPlaces = ({
  rows,
  draw,
}: {
  rows: readonly SettingRow[];
  draw: (row: SettingRow) => VNode;
}): VNode => (
  <section>
    <h3 class="st-places-title">Where tools come from</h3>
    {rows.map(draw)}
  </section>
);
