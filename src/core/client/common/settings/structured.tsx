/* The Structured view of Settings > Tools (the feature "Tools view", Peter, 2026-12-22): a field that asks what a person
   wants to do, filters, and the tools in groups by what they are for, each with what it does and its keywords, a click on
   which finds the tools that share it. The rows themselves are the dialog's (dialog.tsx, SettingRowShown), so a tool can do
   here all it can in the Standard view. What it works out is structured.ts. */
import type { VNode } from 'preact';
import { ico } from '../symbols';
import type { SettingRow } from './use-fetch';
import { chipsOf, KIND_FILTERS, namesOf, OTHER_FILTERS, useStructuredTools, type ToolGroup } from './structured';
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

const Group = ({
  group,
  open,
  toggle,
  children,
}: {
  group: ToolGroup;
  open: boolean;
  toggle: () => void;
  children: VNode[];
}): VNode => (
  <section class="st-group" data-purpose={group.id}>
    <button type="button" class="st-group-head" aria-expanded={open} onClick={toggle}>
      <span class={'tw' + (open ? ' open' : '')}>{ico('chev')}</span>
      <span class="st-group-name">{group.name}</span>
      <span class="st-group-about">{group.about}</span>
      <span class="st-group-count">{`${String(group.on)} of ${String(group.rows.length)} on`}</span>
      {open ? '' : <span class="st-group-tools">{namesOf(group.rows)}</span>}
    </button>
    {open ? <div class="st-group-rows">{children}</div> : ''}
  </section>
);

export const StructuredTools = (props: {
  rows: readonly SettingRow[];
  /* draws a row, with what is typed here and what a click on one of its words does */
  draw: (row: SettingRow, sought: string, seek: (word: string) => void) => VNode;
}): VNode => {
  const { sought, seek, groups, narrowed, others, count, chosen, filter, isOpen, toggle, clear } =
    useStructuredTools(props);

  return (
    <div class="st-structured">
      <input
        class="in"
        id="st-tools-q"
        type="search"
        autocomplete="off"
        data-1p-ignore
        data-lpignore="true"
        placeholder="What do you want to do? Try roadmap, map, C# or .md"
        aria-label="Find a tool by what you want to do"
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
              {`${String(count)} ${count === 1 ? 'tool' : 'tools'}`}
            </span>
            <button type="button" class="st-chip st-clear" onClick={clear}>
              Show all
            </button>
          </>
        ) : (
          ''
        )}
      </div>
      {groups.map(group => (
        <Group
          key={group.id}
          group={group}
          open={isOpen(group.id)}
          toggle={() => {
            toggle(group.id);
          }}
        >
          {group.rows.map(row => props.draw(row, sought, seek))}
        </Group>
      ))}
      {groups.length ? '' : <div class="hint">No tool fits this. Try another word, or fewer filters.</div>}
      {others.length && !narrowed ? (
        <section class="st-group">
          <h3 class="st-group-title">Where tools come from</h3>
          {others.map(row => props.draw(row, '', seek))}
        </section>
      ) : (
        ''
      )}
    </div>
  );
};
