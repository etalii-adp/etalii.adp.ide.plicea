/* What a .NET solution's designer looks like: the bar of actions at the top with the startup project beside it, the tabs
   of its pages under it (Projects, Folders, Configurations, Output), and the page that is chosen as tables and forms,
   the way Visual Studio's solution properties lay a solution out. A field is set when it is left or its choice changes.
   Everything this draws is worked out in opened.ts (useNetSolution). */
import type { VNode } from 'preact';
import { Tab, TabStrip } from '../../../../../core/client/common/tool/kit';
import { OutputPane, RunBar } from '../../../../libraries/library-dotnet/0.0.1/client/public';
import { PAGES, useNetSolution, useTyped, viewWith, type NetSolutionShown, type NetSolutionView } from './opened';

/* a choice of a solution folder, the top first */
const FolderChoice = ({
  s,
  value,
  label,
  set,
}: {
  s: NetSolutionView;
  value: string;
  label: string;
  set: (folder: string) => void;
}): VNode => (
  <select
    class="in"
    aria-label={label}
    value={value}
    disabled={s.locked}
    onChange={event => {
      set(event.currentTarget.value);
    }}
  >
    <option value="">{s.folderLabel('')}</option>
    {s.folders.map(one => (
      <option key={one} value={one}>
        {one}
      </option>
    ))}
  </select>
);

const Projects = ({ s }: { s: NetSolutionView }): VNode => {
  const typed = useTyped();
  return (
    <>
      <h3>Projects</h3>
      {s.rows.length ? (
        <table class="grid net-grid">
          <thead>
            <tr>
              <th>Project</th>
              <th>Solution folder</th>
              <th>Shown as</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {s.rows.map(row => (
              <tr key={row.project.path}>
                <td>
                  <button
                    type="button"
                    class="lnk"
                    title={row.project.path}
                    disabled={!row.item}
                    onClick={() => {
                      s.open(row);
                    }}
                  >
                    {row.name}
                  </button>
                </td>
                <td>
                  <FolderChoice
                    s={s}
                    value={row.project.folder}
                    label={`Solution folder of ${row.name}`}
                    set={folder => {
                      s.moveProject(row.project.path, folder);
                    }}
                  />
                </td>
                <td>
                  <input
                    class="in"
                    aria-label={`Name ${row.name} is shown by`}
                    value={row.project.displayName ?? ''}
                    placeholder="Its file name"
                    disabled={s.locked}
                    onChange={event => {
                      s.setDisplayName(row.project.path, event.currentTarget.value);
                    }}
                  />
                </td>
                <td>
                  <button
                    type="button"
                    class="btn"
                    disabled={s.locked}
                    onClick={() => {
                      s.removeProject(row.project.path);
                    }}
                  >
                    Remove
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p class="net-none">No projects yet: add a project of the hierarchy below.</p>
      )}
      <form
        class="net-add"
        onSubmit={event => {
          event.preventDefault();
          s.addProject(typed.chosen, typed.into);
          typed.choose('');
        }}
      >
        <select
          class="in"
          aria-label="Project to add"
          value={typed.chosen}
          disabled={s.locked || !s.addable.length}
          onChange={event => {
            typed.choose(event.currentTarget.value);
          }}
        >
          <option value="">{s.addable.length ? 'Choose a project' : 'Every project of the hierarchy is in it'}</option>
          {s.addable.map(one => (
            <option key={one.item.id} value={one.address}>
              {one.item.name} ({one.address})
            </option>
          ))}
        </select>
        <FolderChoice s={s} value={typed.into} label="Solution folder to add it to" set={typed.putInto} />
        <button type="submit" class="btn" disabled={s.locked || !typed.chosen}>
          Add Project
        </button>
      </form>
      <h3>Startup</h3>
      <label class="fl">
        <span>Startup project</span>
        <select
          class="in"
          value={s.startup}
          disabled={!s.startable.length}
          onChange={event => {
            s.chooseStartup(event.currentTarget.value);
          }}
        >
          {s.startable.length ? null : <option value="">No project starts a program</option>}
          {s.startable.map(row => (
            <option key={row.project.path} value={row.project.path}>
              {row.name}
            </option>
          ))}
        </select>
      </label>
    </>
  );
};

const Folders = ({ s }: { s: NetSolutionView }): VNode => {
  const typed = useTyped();
  return (
    <>
      <h3>Solution folders</h3>
      {s.folders.length ? (
        <table class="grid net-grid">
          <tbody>
            {s.folders.map(folder => (
              <tr key={folder}>
                <td>
                  <input
                    class="in"
                    aria-label={`Name of ${folder}`}
                    value={folder}
                    disabled={s.locked}
                    onChange={event => {
                      s.renameFolder(folder, event.currentTarget.value);
                    }}
                  />
                </td>
                <td>
                  {s.rows.filter(row => row.project.folder === folder).length} project
                  {s.rows.filter(row => row.project.folder === folder).length === 1 ? '' : 's'}
                </td>
                <td>
                  <button
                    type="button"
                    class="btn"
                    disabled={s.locked}
                    onClick={() => {
                      s.removeFolder(folder);
                    }}
                  >
                    Remove
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p class="net-none">No solution folders.</p>
      )}
      <form
        class="net-add"
        onSubmit={event => {
          event.preventDefault();
          s.addFolder(typed.folder);
          typed.setFolder('');
        }}
      >
        <input
          class="in"
          aria-label="New solution folder"
          placeholder="As /src/ or /tests/unit/"
          value={typed.folder}
          disabled={s.locked}
          onInput={event => {
            typed.setFolder(event.currentTarget.value);
          }}
        />
        <button type="submit" class="btn" disabled={s.locked || !typed.folder.trim()}>
          Add Folder
        </button>
      </form>
    </>
  );
};

/* a list of names, each taken away by its cross, with a field that adds one */
const Names = ({
  s,
  title,
  names,
  set,
  typed,
  type,
  placeholder,
}: {
  s: NetSolutionView;
  title: string;
  names: readonly string[];
  set: (names: readonly string[]) => void;
  typed: string;
  type: (value: string) => void;
  placeholder: string;
}): VNode => (
  <>
    <h3>{title}</h3>
    <div class="chips">
      {names.map(name => (
        <span key={name} class="net-chip">
          {name}
          <button
            type="button"
            class="ib"
            title={`Remove ${name}`}
            aria-label={`Remove ${name}`}
            disabled={s.locked || names.length < 2}
            onClick={() => {
              set(names.filter(one => one !== name));
            }}
          >
            ×
          </button>
        </span>
      ))}
    </div>
    <form
      class="net-add"
      onSubmit={event => {
        event.preventDefault();
        if (typed.trim() && !names.includes(typed.trim())) {
          set([...names, typed.trim()]);
        }
        type('');
      }}
    >
      <input
        class="in"
        aria-label={`New ${title.toLowerCase()}`}
        placeholder={placeholder}
        value={typed}
        disabled={s.locked}
        onInput={event => {
          type(event.currentTarget.value);
        }}
      />
      <button type="submit" class="btn" disabled={s.locked || !typed.trim()}>
        Add
      </button>
    </form>
  </>
);

const Configurations = ({ s }: { s: NetSolutionView }): VNode => {
  const typed = useTyped();
  return (
    <>
      {s.written ? null : (
        <p class="net-none">The file names no configurations, so Debug and Release on Any CPU hold.</p>
      )}
      <Names
        s={s}
        title="Build types"
        names={s.buildTypes}
        set={s.setBuildTypes}
        typed={typed.buildType}
        type={typed.setBuildType}
        placeholder="As Staging"
      />
      <Names
        s={s}
        title="Platforms"
        names={s.platforms}
        set={s.setPlatforms}
        typed={typed.platform}
        type={typed.setPlatform}
        placeholder="As x64 or ARM64"
      />
    </>
  );
};

export const NetSolution = (props: NetSolutionShown): VNode => {
  const s = useNetSolution(props);
  if (!s.solution) {
    return <div class="tool net"></div>;
  }
  return (
    <div class="tool net">
      <RunBar
        runs={s.runs}
        configurations={s.buildTypes}
        configuration={s.configuration}
        choose={s.chooseConfiguration}
        runnable={s.startable.length > 0}
        run={s.run}
        debug={s.debug}
      />
      <TabStrip label="Solution properties">
        {PAGES.map(page => (
          <Tab
            key={page}
            on={s.page === page}
            choose={() => {
              s.choosePage(page);
            }}
          >
            {page}
          </Tab>
        ))}
      </TabStrip>
      {s.page === 'Output' ? (
        <OutputPane lines={s.runs.output} clear={s.runs.clear} />
      ) : (
        <div class="scroll">
          <div class="form">
            {s.unreadable ? (
              <p class="net-none">{s.unreadable} Open it as text to put it right.</p>
            ) : s.page === 'Projects' ? (
              <Projects s={s} />
            ) : s.page === 'Folders' ? (
              <Folders s={s} />
            ) : (
              <Configurations s={s} />
            )}
          </div>
        </div>
      )}
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ NetSolution });
