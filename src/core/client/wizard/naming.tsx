/* The step that names the project and says where it is kept. */
import { Dropdown } from '../portal/tool/kit/controls/dropdown.tsx';
import type { WorkspaceInfo } from '../../storage';
import type { VNode } from 'preact';
import { ico } from '../portal/symbols';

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
  asked: ReadonlyArray<readonly [title: string, labels: readonly string[]]>;
  typed: (field: 'name' | 'path' | 'branch', value: string) => void;
}): VNode => (
  <>
    <div class="wz-form">
      <label htmlFor="wz-name">Name</label>
      <input
        class="in"
        id="wz-name"
        maxlength={60}
        autocomplete="off"
        spellcheck={false}
        value={name}
        aria-invalid={refused ? 'true' : undefined}
        aria-describedby={refused ? 'wz-err' : undefined}
        onInput={event => {
          typed('name', event.currentTarget.value);
        }}
      />
      <p class="wz-err" id="wz-err" role="alert" hidden={!refused}>
        {refused}
      </p>
      {workspaces.length > 1 && (
        <>
          <label htmlFor="wz-ws">Workspace</label>
          <Dropdown
            id="wz-ws"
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
      <label htmlFor="wz-path">Location</label>
      <input
        class="in mono"
        id="wz-path"
        autocomplete="off"
        spellcheck={false}
        value={path}
        placeholder={folder}
        onInput={event => {
          typed('path', event.currentTarget.value);
        }}
      />
      <label htmlFor="wz-branch">Branch</label>
      <input
        class="in mono"
        id="wz-branch"
        autocomplete="off"
        spellcheck={false}
        value={branch}
        placeholder="main"
        disabled={fixed}
        title={fixed ? 'A copy of an example is on the branch the example is on' : undefined}
        onInput={event => {
          typed('branch', event.currentTarget.value);
        }}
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
