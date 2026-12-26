/* What the designers of a solution and of a project look like in every language: the bar of actions at the top, the tabs
   of the pages under it, and the page that is chosen as fields and lists. The fields are the .fl of tools.css; a list
   (Listing) is a table and the forms that add to it, all in the same columns. What a language shows in them is its own
   library's and tools'. */
import type { ComponentChildren, VNode } from 'preact';
import { Tab, TabStrip } from '../../../../../core/client/common/tool/kit';
import { templateOf, type Column } from './columns';

/** The bar of actions, with what is being done at its right. */
export const ActionBar = ({
  label,
  doing,
  children,
}: {
  label: string;
  doing: string;
  children: ComponentChildren;
}): VNode => (
  <div class="cd-bar" role="toolbar" aria-label={label}>
    {children}
    <span class="cd-doing" aria-live="polite">
      {doing}
    </span>
  </div>
);

/** A line that says something about the page or the list. */
export const Note = ({ children }: { children: ComponentChildren }): VNode => <p class="cd-none">{children}</p>;

/** The designer: its bar, the tabs of its pages and the page that is chosen, or why its file cannot be read. */
export const CodeDesigner = <Page extends string>({
  tool,
  bar,
  label,
  pages,
  page,
  choosePage,
  unreadable,
  children,
}: {
  /* the class the designers of the language go by */
  tool: string;
  bar: ComponentChildren;
  label: string;
  pages: readonly Page[];
  page: Page;
  choosePage: (page: Page) => void;
  unreadable: string | null;
  children: ComponentChildren;
}): VNode => (
  <div class={`tool cd ${tool}`}>
    {bar}
    <TabStrip label={label}>
      {pages.map(one => (
        <Tab
          key={one}
          on={page === one}
          choose={() => {
            choosePage(one);
          }}
        >
          {one}
        </Tab>
      ))}
    </TabStrip>
    <div class="scroll">
      <div class="form">{unreadable ? <Note>{unreadable} Open it as text to put it right.</Note> : children}</div>
    </div>
  </div>
);

/** A list: its table (.cd-grid) and the forms that add to it (.cd-add), in the same columns. */
export const Listing = ({ columns, children }: { columns: readonly Column[]; children: ComponentChildren }): VNode => (
  <div class="cd-list" style={{ '--cd-columns': templateOf(columns) }}>
    {children}
  </div>
);

/** The button at the end of a row that takes its entry away. */
export const RemoveButton = ({
  name,
  disabled,
  remove,
}: {
  name: string;
  disabled: boolean;
  remove: () => void;
}): VNode => (
  <button type="button" class="btn" title={`Remove ${name}`} disabled={disabled} onClick={remove}>
    Remove
  </button>
);

/** The button at the end of a form that adds an entry, under those that remove one. `what` says what it adds. */
export const AddButton = ({ what, disabled }: { what: string; disabled: boolean }): VNode => (
  <button type="submit" class="btn" title={`Add ${what}`} aria-label={`Add ${what}`} disabled={disabled}>
    Add
  </button>
);
