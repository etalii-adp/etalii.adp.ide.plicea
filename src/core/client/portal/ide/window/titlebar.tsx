/* What the scripts draw in the title bar and the status bar: the menus, what the widgets say, and the status of the
   selected item, of validation, of git and of the storage. The widgets themselves are part of the page. */
import type { VNode } from 'preact';
import { ico } from '../../symbols';
import type { StorageNote } from './titlebar-shared';

/* the menus of the title bar; open gets the name of the one that was clicked, and its button */
export const Menus = ({
  names,
  open,
}: {
  names: readonly string[];
  open: (name: string, button: HTMLElement) => void;
}): VNode => (
  <>
    {names.map(name => (
      <button
        class="tbtn"
        data-m={name}
        onClick={event => {
          open(name, event.currentTarget);
        }}
      >
        {name}
      </button>
    ))}
  </>
);

/* what the project widget says: the project that is open */
export const ProjectLabel = ({ initials, name }: { initials: string; name: string }): VNode => (
  <>
    <span class="pbadge">{initials}</span>
    <span>{name}</span>
  </>
);

/* what the branch widget says: the branch that is checked out, and what the repository is in the middle of, where it
   is in the middle of something */
export const BranchLabel = ({ branch, operation }: { branch: string; operation: string }): VNode => (
  <>
    {ico('branch', 'c-muted')}
    <span>{branch}</span>
    {operation ? <span class="op">{operation}</span> : null}
    {ico('dropdown', 'c-muted drop')}
  </>
);

/* what the run widget says: what the run button starts */
export const Avatar = ({ initials }: { initials: string }): VNode => <span class="avatar">{initials}</span>;

/* trail is where the selected item is in the hierarchy; view is how its level shows; code says that it is text with
   lines; toggle shows or hides a tool window */
export const Status = ({
  trail,
  path,
  id,
  errors,
  warnings,
  risen,
  view,
  code,
  language,
  linked,
  environments,
  git,
  branch,
  behind,
  ahead,
  fetched,
  storage,
  noRemote,
  defineRemote,
  toggle,
}: {
  trail: string;
  path: string;
  id: string;
  errors: number;
  warnings: number;
  /* how many times the errors grew in number, which draws the eye to the button that opens the Problems */
  risen: number;
  view: string;
  code: boolean;
  /* how the language service of the shown file's language is, where a language tool serves the file (ide-language) */
  language: { readonly text: string; readonly title: string; open: (button: HTMLElement) => void } | null;
  linked: number;
  environments: readonly string[];
  /* whether a tool holds git's window (page-parts.ts): without one, the status bar says nothing of git */
  git: boolean;
  branch: string;
  behind: number;
  ahead: number;
  fetched: string;
  storage: StorageNote | null;
  /* what the warning that the repository goes nowhere says, or nothing; pressed, it sets a remote up (spec 106) */
  noRemote: string;
  defineRemote: () => void;
  toggle: (toolWindow: 'problems' | 'git') => void;
}): VNode => (
  <>
    <span class="st path" title={path}>
      {trail}
    </span>
    <button
      key={`problems-${risen}`}
      class={risen ? 'st risen' : 'st'}
      data-tw="problems"
      title="Open Problems"
      onClick={() => {
        toggle('problems');
      }}
    >
      {ico('error', 'c-red')}
      {errors}
      {ico('warning', 'c-yellow')}
      {warnings}
    </button>
    <span class="st mono hide-s" title="Hidden item ID">{`ID ${id}`}</span>
    <span class="st hide-s">{view}</span>
    {/* what the tool that shows says of its document (StatusNote of the tool kit draws it here) */}
    <span class="st hide-s" id="status-tool" role="status"></span>
    {code ? <span class="st hide-s">Ln 1, Col 1 · LF · UTF-8</span> : ''}
    {language ? (
      <button
        key="language"
        class="st hide-s"
        id="st-language"
        title={language.title}
        onClick={event => {
          language.open(event.currentTarget);
        }}
      >
        {language.text}
      </button>
    ) : (
      ''
    )}
    <span class="st hide-s">
      {ico('link')}
      {`${linked} linked repositories`}
    </span>
    {environments.map(note => (
      <span class="st hide-s">
        <span class="led"></span>
        {note}
      </span>
    ))}
    {git && (
      <button
        key="git"
        class="st"
        data-tw="git"
        title="Open Git"
        onClick={() => {
          toggle('git');
        }}
      >
        {ico('branch')}
        {`${branch} ${behind ? '↓' + behind : ''} ${ahead ? '↑' + ahead : ''}`}
      </button>
    )}
    {git && <span class="st hide-s">{fetched}</span>}
    {noRemote ? (
      <button class="st" id="st-remote" title="Manage Remotes" onClick={defineRemote}>
        {ico('warning', 'c-yellow')}
        {noRemote}
      </button>
    ) : (
      ''
    )}
    {storage ? (
      <span class="st" id="st-storage" role="status">
        {ico(storage.offline ? 'warning' : 'fetch', storage.offline ? 'c-yellow' : 'c-muted')}
        {storage.text}
      </span>
    ) : (
      ''
    )}
  </>
);
