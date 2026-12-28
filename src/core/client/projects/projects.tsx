/* What the project overview draws: who is signed in, and the rows of the list. */
import { Dropdown } from '../portal/tool/kit/controls/dropdown.tsx';
import type { VNode } from 'preact';
import { ico } from '../portal/symbols';
import type { ProjectInfo, UserInfo, WorkspaceInfo } from '../../storage';

export const SignedIn = ({ user }: { user: UserInfo }): VNode => (
  <>
    <span class="avatar" style="margin:0">
      {user.initials}
    </span>{' '}
    {user.name} <span>Sign out</span>
  </>
);

/* asked is told where a row is asked for its menu, where the list has one */
const ProjectRow = ({
  project,
  open,
  asked,
}: {
  project: ProjectInfo;
  open: (id: string) => void;
  asked?: ((project: ProjectInfo, event: MouseEvent) => void) | undefined;
}): VNode => (
  <button
    class="pj-row"
    data-p={project.id}
    onClick={() => {
      open(project.id);
    }}
    onContextMenu={
      asked &&
      (event => {
        asked(project, event);
      })
    }
  >
    <span class="av" style={`background:var(--${project.colour})`}>
      {project.initials}
    </span>
    <span class="pj-t">
      <b>{project.name}</b>
      <small>{project.about}</small>
      <small class="mono">{project.path}</small>
    </span>
    <span class="pj-m">
      {project.errors ? (
        <span class="chip">
          {ico('error', 'c-red')}
          {project.errors}
        </span>
      ) : (
        ''
      )}
      <span class="chip">
        {ico('branch')}
        {project.branch}
      </span>
      <span class="when">{project.opened}</span>
    </span>
  </button>
);

/* A workspace over its projects: its name, its folder, and the button of its menu. One with no menu is what holds the
   projects in folders outside every workspace. */
const WorkspaceHeader = ({
  name,
  folder,
  id,
  menu,
}: {
  name: string;
  folder: string;
  id: string;
  menu?: (button: HTMLElement) => void;
}): VNode => (
  <div class="pj-ws" data-ws={id}>
    {ico('folder')}
    <b>{name}</b>
    <small class="mono">{folder}</small>
    {menu && (
      <button
        class="tbtn pj-ws-more"
        aria-label={`Workspace ${name}`}
        onClick={event => {
          menu(event.currentTarget);
        }}
      >
        {ico('more')}
      </button>
    )}
  </div>
);

/* The rows that are shown, or why there are none; any says whether there is a project at all, and open gets the project
   that was clicked. Where the person has workspaces the rows are under a header per workspace, and under one more for
   the projects in folders outside them; whole says that nothing is left out, so that a workspace with nothing in it
   shows as well. */
export const ProjectRows = ({
  rows,
  any,
  workspaces,
  whole,
  open,
  asked,
  menu,
}: {
  rows: readonly ProjectInfo[];
  any: boolean;
  workspaces: readonly WorkspaceInfo[];
  whole: boolean;
  open: (id: string) => void;
  asked?: ((project: ProjectInfo, event: MouseEvent) => void) | undefined;
  menu: (workspace: WorkspaceInfo, button: HTMLElement) => void;
}): VNode => {
  const listed = (few: readonly ProjectInfo[]): VNode[] =>
    few.map(row => <ProjectRow key={row.id} project={row} open={open} asked={asked} />);
  const none = <div class="hint">{any ? 'No project matches that search.' : 'There are no projects yet.'}</div>;
  if (!workspaces.length) {
    return rows.length ? <>{listed(rows)}</> : none;
  }
  const outside = rows.filter(row => !workspaces.some(workspace => workspace.id === row.workspaceId));
  return (
    <>
      {workspaces.map(workspace => {
        const held = rows.filter(row => row.workspaceId === workspace.id);
        return held.length || whole ? (
          <section key={workspace.id}>
            <WorkspaceHeader
              id={workspace.id}
              name={workspace.name}
              folder={workspace.folder}
              menu={button => {
                menu(workspace, button);
              }}
            />
            {held.length ? listed(held) : <div class="hint pj-ws-none">Nothing is in this workspace yet.</div>}
          </section>
        ) : null;
      })}
      {outside.length ? (
        <section key="">
          <WorkspaceHeader id="" name="Other folders" folder="" />
          {listed(outside)}
        </section>
      ) : null}
      {!rows.length && !whole ? none : null}
    </>
  );
};

/* what "New Workspace" and "Rename" ask: the name, which is the one it has where it has one */
export const WorkspaceName = ({ name }: { name: string }): VNode => (
  <>
    <label htmlFor="ws-name">Name</label>
    <input class="in" id="ws-name" maxlength={60} autocomplete="off" spellcheck={false} value={name} />
    <small class="dlg-hint">A workspace is a folder of your own that holds repositories.</small>
  </>
);
/* what "Delete" of a workspace asks */
/* In the online version (etalii.adp spec 105, FR-044), losses are the projects of the workspace with what of each is lost for
   good, and the name is typed to confirm the delete. */
export const WorkspaceGoes = ({
  workspace,
  losses,
}: {
  workspace: WorkspaceInfo;
  losses?: ReadonlyArray<{ name: string; lost: string }>;
}): VNode => (
  <>
    <p id="ws-goes">
      {workspace.repositories
        ? `${workspace.name} holds ${workspace.repositories} ${workspace.repositories === 1 ? 'repository. It is' : 'repositories. They are'} deleted with it, files and all.`
        : `${workspace.name} holds nothing. Its folder is deleted.`}
    </p>
    {losses ? (
      <>
        {losses.some(one => one.lost) ? (
          <>
            <p class="ws-perma">
              <b>Lost for good.</b> This work is in this browser only and cannot be brought back:
            </p>
            <ul id="ws-lost">
              {losses
                .filter(one => one.lost)
                .map(one => (
                  <li key={one.name} data-lost={one.name}>
                    <b>{one.name}</b>: {one.lost}
                  </li>
                ))}
            </ul>
          </>
        ) : null}
        {losses.some(one => !one.lost) ? (
          <p id="ws-safe">
            On a remote, and can be cloned again:{' '}
            {losses
              .filter(one => !one.lost)
              .map(one => one.name)
              .join(', ')}
            .
          </p>
        ) : null}
        <label htmlFor="ws-confirm">
          Type <b>{workspace.name}</b> to delete it
        </label>
        <input class="in" id="ws-confirm" autocomplete="off" spellcheck={false} />
      </>
    ) : null}
  </>
);

/* What "Clone Repository" asks, as "Get from Version Control" of a JetBrains IDE does, with the branch or the tag and
   the root folder that name a project beside its repository. folder is where it is cloned when none is named, ready
   that an address is typed, busy that git is cloning, and refused why it was not cloned, which is git's own words
   where git refused. Where the person has more than one workspace, workspaces are those to choose from and chosen
   the one it is cloned into. */
export const CloneRepository = ({
  folder,
  workspaces,
  chosen,
  choose,
  ready,
  busy,
  refused,
  typed,
  clone,
  cancel,
}: {
  folder: string;
  workspaces: readonly WorkspaceInfo[];
  chosen: string;
  choose: (id: string) => void;
  ready: boolean;
  busy: boolean;
  refused: string;
  typed: (address: string) => void;
  clone: () => void;
  cancel: () => void;
}): VNode => (
  <div class="veil">
    <form
      class="dlg"
      id="cl"
      aria-label="Clone Repository"
      onSubmit={event => {
        event.preventDefault();
        if (ready && !busy) {
          clone();
        }
      }}
    >
      <h2>Clone Repository</h2>
      <label htmlFor="cl-url">URL</label>
      <input
        class="in mono"
        id="cl-url"
        autocomplete="off"
        spellcheck={false}
        disabled={busy}
        onInput={event => {
          typed(event.currentTarget.value);
        }}
      />
      <small class="dlg-hint">The address of the repository, as git takes one in a terminal.</small>
      {workspaces.length > 1 && (
        <>
          <label htmlFor="cl-ws">Workspace</label>
          <Dropdown
            id="cl-ws"
            disabled={busy}
            onChange={event => {
              choose(event.currentTarget.value);
            }}
          >
            {workspaces.map(workspace => (
              <option key={workspace.id} value={workspace.id} selected={workspace.id === chosen}>
                {workspace.name}
              </option>
            ))}
          </Dropdown>
        </>
      )}
      <label htmlFor="cl-folder">Directory</label>
      <input
        class="in mono"
        id="cl-folder"
        autocomplete="off"
        spellcheck={false}
        disabled={busy}
        placeholder={folder}
      />
      <small class="dlg-hint">A folder of this computer that is empty or not there yet.</small>
      <label htmlFor="cl-ref">Branch or tag</label>
      <input
        class="in mono"
        id="cl-ref"
        autocomplete="off"
        spellcheck={false}
        disabled={busy}
        placeholder="The branch the repository has checked out"
      />
      <label htmlFor="cl-root">Root folder of the project</label>
      <input
        class="in mono"
        id="cl-root"
        autocomplete="off"
        spellcheck={false}
        disabled={busy}
        placeholder="The repository itself"
      />
      <small class="dlg-hint">Where the project is in the repository, when it is not the repository itself.</small>
      <p class="dlg-no" id="cl-no" role="alert" hidden={!refused}>
        {refused}
      </p>
      <small class="dlg-hint" id="cl-busy" hidden={!busy}>
        git is cloning the repository. This can be closed: the project is listed when git is done.
      </small>
      <div class="acts">
        <button type="button" class="btn" id="cl-cancel" data-x="" onClick={cancel}>
          {busy ? 'Close' : 'Cancel'}
        </button>
        <button type="submit" class="btn pri" id="cl-ok" disabled={!ready || busy}>
          {busy ? 'Cloning…' : 'Clone'}
        </button>
      </div>
    </form>
  </div>
);

/* what "Open" asks where the storage opens folders of the computer it runs on */
export const OpenFolder = (): VNode => (
  <>
    <label htmlFor="of-folder">Folder</label>
    <input class="in mono" id="of-folder" autocomplete="off" spellcheck={false} />
    <small class="dlg-hint">A folder in a clone of a repository on this computer, as the computer names it.</small>
    <label htmlFor="of-root">Root folder of the project</label>
    <input class="in mono" id="of-root" autocomplete="off" spellcheck={false} placeholder="The folder itself" />
    <small class="dlg-hint">Where the project is in that folder, when it is not the folder itself.</small>
  </>
);
