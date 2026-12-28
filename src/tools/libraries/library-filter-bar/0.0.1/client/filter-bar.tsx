/* What the tools that filter rows share of their bar and of the editor of their filter, taken from the knowledge
   designer's table (etalii.adp spec 098) so that the prompt queue (spec 111) filters with the same concepts: the search
   that opens from its button, each condition as an item of the bar that opens the editor and is removed with its
   cross, and the editor's list of conditions, all of which have to match or any one of which is enough, with what adds
   one. These are plain parts that name no tool: what a condition is, what it says and what it compares, each tool says
   itself. Their looks are in src/core/client/portal/ide/css/tools.css. */
import { Dropdown } from '../../../../../core/client/portal/tool/kit';
import type { ComponentChildren, VNode } from 'preact';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { typedIn } from './filter-bar';

/* An item of the bar: what it says opens its editor, and its × takes it away; a tool that cannot be changed only says
   it. `says` and `at` name it for the tests and for the editor it opens. */
export const FilterItem = ({
  says,
  at,
  icon,
  words,
  locked,
  open,
  remove,
  openTitle,
  removeTitle,
}: {
  says: string;
  at: number;
  icon: string;
  words: string;
  locked?: boolean;
  open: () => void;
  remove: () => void;
  openTitle: string;
  removeTitle: string;
}): VNode =>
  locked ? (
    <span class="chip" data-says={says} data-at={at}>
      {ico(icon)}
      {words}
    </span>
  ) : (
    <span class="chip" data-says={says} data-at={at}>
      <button class="fb-item" title={openTitle} onClick={open}>
        {ico(icon)}
        {words}
      </button>
      <button class="ib fb-x" title={removeTitle} onClick={remove}>
        {ico('x')}
      </button>
    </span>
  );

/* The search of the bar: a button until it is pressed, then a field, which Escape empties and closes, and which closes
   when it is left empty. */
export const FindBox = ({
  id,
  title,
  search,
  finding,
  find,
  seek,
}: {
  id: string;
  title: string;
  search: string;
  finding: boolean;
  find: (text: string) => void;
  seek: (on: boolean) => void;
}): VNode =>
  finding || search ? (
    <label class="find">
      {ico('search')}
      <input
        autocomplete="off"
        class="in"
        placeholder="Search"
        aria-label={title}
        ref={typedIn}
        value={search}
        onInput={event => {
          find(event.currentTarget.value);
        }}
        onKeyDown={event => {
          if (event.key !== 'Escape') {
            return;
          }
          event.stopPropagation();
          find('');
          seek(false);
        }}
        onBlur={event => {
          if (!event.currentTarget.value) {
            seek(false);
          }
        }}
      />
    </label>
  ) : (
    <button
      class="ib"
      id={id}
      title={title}
      onClick={() => {
        seek(true);
      }}
    >
      {ico('search')}
    </button>
  );

/* A line of the editor: what it holds side by side, at the height of the others. */
export const FilterLine = ({ children, ...rest }: { children: ComponentChildren; class?: string }): VNode => (
  <div {...rest} class={'fb-line' + (rest.class ? ' ' + rest.class : '')}>
    {children}
  </div>
);

/* One condition of the editor: what the tool puts in it (what it compares, how and with what), and its ×. `at` names
   it, as the path of its place where conditions are in groups. */
export const ConditionLine = ({
  at,
  remove,
  children,
}: {
  at: string;
  remove: () => void;
  children: ComponentChildren;
}): VNode => (
  <div class="fb-line fb-cond" data-cond={at}>
    {children}
    <span class="sp"></span>
    <button class="ib" title="Remove this condition" data-drop={at} onClick={remove}>
      {ico('x')}
    </button>
  </div>
);

/* The conditions of a filter, or of a group of them: whether all have to match or any one is enough, what the tool
   draws of each, and what adds one (`adds`). A group (`at` not empty) stands in from the list it is in, and is removed
   with its ×. */
export const Conditions = ({
  at,
  match,
  setMatch,
  remove,
  adds,
  children,
}: {
  at: string;
  match: 'all' | 'any';
  setMatch: (to: 'all' | 'any') => void;
  remove?: (() => void) | undefined;
  adds: ComponentChildren;
  children: ComponentChildren;
}): VNode => (
  <div class={'fb-conds' + (at ? ' nested' : '')} data-conds={at}>
    <div class="fb-line">
      <span>{at ? 'Rows that match' : 'Show the rows that match'}</span>
      <Dropdown
        aria-label="All or any"
        data-match={at}
        value={match}
        onChange={event => {
          setMatch(event.currentTarget.value === 'any' ? 'any' : 'all');
        }}
      >
        <option value="all">all</option>
        <option value="any">any</option>
      </Dropdown>
      <span>of these</span>
      <span class="sp"></span>
      {remove ? (
        <button class="ib" title="Remove this group" data-drop={at} onClick={remove}>
          {ico('x')}
        </button>
      ) : (
        ''
      )}
    </div>
    {children}
    <div class="fb-line">{adds}</div>
  </div>
);
