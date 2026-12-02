/* What the project overview draws: who is signed in, and the rows of the list. */
import type { VNode } from 'preact';
import { ico } from '../common/icons.tsx';
import type { ProjectInfo, UserInfo } from '../storage';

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
  asked?: (project: ProjectInfo, event: MouseEvent) => void;
}): VNode => (
  <button
    class="pj-row"
    data-p={project.id}
    onClick={() => open(project.id)}
    onContextMenu={asked && (event => asked(project, event))}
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

/* the rows that are shown, or why there are none; any says whether there is a project at all, and open gets the project
   that was clicked */
export const ProjectRows = ({
  rows,
  any,
  open,
  asked,
}: {
  rows: readonly ProjectInfo[];
  any: boolean;
  open: (id: string) => void;
  asked?: (project: ProjectInfo, event: MouseEvent) => void;
}): VNode =>
  rows.length ? (
    <>
      {rows.map(row => (
        <ProjectRow key={row.id} project={row} open={open} asked={asked} />
      ))}
    </>
  ) : (
    <div class="hint">{any ? 'No project matches that search.' : 'There are no projects yet.'}</div>
  );

/* What "Clone Repository" asks, as "Get from Version Control" of a JetBrains IDE does, with the branch or the tag and
   the root folder that name a project beside its repository. folder is where it is cloned when none is named, ready
   that an address is typed, busy that git is cloning, and refused why it was not cloned, which is git's own words
   where git refused. */
export const CloneRepository = ({
  folder,
  ready,
  busy,
  refused,
  typed,
  clone,
  cancel,
}: {
  folder: string;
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
        if (ready && !busy) clone();
      }}
    >
      <h2>Clone Repository</h2>
      <label for="cl-url">URL</label>
      <input
        class="in mono"
        id="cl-url"
        autocomplete="off"
        spellcheck={false}
        disabled={busy}
        onInput={event => typed(event.currentTarget.value)}
      />
      <small class="dlg-hint">The address of the repository, as git takes one in a terminal.</small>
      <label for="cl-folder">Directory</label>
      <input
        class="in mono"
        id="cl-folder"
        autocomplete="off"
        spellcheck={false}
        disabled={busy}
        placeholder={folder}
      />
      <small class="dlg-hint">A folder of this computer that is empty or not there yet.</small>
      <label for="cl-ref">Branch or tag</label>
      <input
        class="in mono"
        id="cl-ref"
        autocomplete="off"
        spellcheck={false}
        disabled={busy}
        placeholder="The branch the repository has checked out"
      />
      <label for="cl-root">Root folder of the project</label>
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
    <label for="of-folder">Folder</label>
    <input class="in mono" id="of-folder" autocomplete="off" spellcheck={false} />
    <small class="dlg-hint">A folder in a clone of a repository on this computer, as the computer names it.</small>
    <label for="of-root">Root folder of the project</label>
    <input class="in mono" id="of-root" autocomplete="off" spellcheck={false} placeholder="The folder itself" />
    <small class="dlg-hint">Where the project is in that folder, when it is not the folder itself.</small>
  </>
);
