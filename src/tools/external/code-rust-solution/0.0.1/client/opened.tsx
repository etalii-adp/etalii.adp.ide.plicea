/* What a Rust solution's designer looks like: the bar of actions at the top, the tabs of its pages under it (Members,
   Shared, Dependencies, Output), and the page that is chosen as tables and forms, the way RustRover shows a Cargo.toml
   and its workspace. A field is set when it is left or its choice changes. Everything this draws is worked out in
   opened.ts (useRustSolution); the bar, the fields, the dependencies and the output are library-rust's, which the Rust
   Project shows too. */
import type { VNode } from 'preact';
import { Tab, TabStrip } from '../../../../../core/client/common/tool/kit';
import { RESOLVERS } from '../../../../libraries/library-rust/0.0.1/public';
import {
  DependenciesPage,
  FieldsPage,
  OutputPane,
  RunBar,
} from '../../../../libraries/library-rust/0.0.1/client/public';
import { PAGES, useRustSolution, useTyped, viewWith, type RustSolutionShown, type RustSolutionView } from './opened';

const Members = ({ s }: { s: RustSolutionView }): VNode => {
  const typed = useTyped();
  return (
    <>
      <h3>Members</h3>
      {s.members.length ? (
        <table class="grid rust-grid">
          <thead>
            <tr>
              <th>Folder</th>
              <th>Crates</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {s.members.map(row => (
              <tr key={row.path}>
                <td>{row.path}</td>
                <td class="rust-crates">
                  {row.crates.length
                    ? row.crates.map(one => (
                        <button
                          key={one.path}
                          type="button"
                          class="lnk"
                          title={one.path}
                          disabled={!one.item}
                          onClick={() => {
                            if (one.item) {
                              s.open(one.item);
                            }
                          }}
                        >
                          {one.name}
                          {one.version ? ` ${one.version}` : ''}
                        </button>
                      ))
                    : 'No crate of the hierarchy'}
                </td>
                <td>
                  <button
                    type="button"
                    class="btn"
                    disabled={s.m.locked}
                    onClick={() => {
                      s.removeMember(row.path);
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
        <p class="rust-none">No members yet: add a crate of the hierarchy, or a folder such as crates/*, below.</p>
      )}
      <form
        class="rust-add"
        onSubmit={event => {
          event.preventDefault();
          s.addMember(typed.chosen);
          typed.choose('');
        }}
      >
        <select
          class="in"
          aria-label="Crate to add"
          value={typed.chosen}
          disabled={s.m.locked || !s.addable.length}
          onChange={event => {
            typed.choose(event.currentTarget.value);
          }}
        >
          <option value="">{s.addable.length ? 'Choose a crate' : 'Every crate of the hierarchy is in it'}</option>
          {s.addable.map(one => (
            <option key={one.item.id} value={one.folder}>
              {one.item.name} ({one.folder})
            </option>
          ))}
        </select>
        <button type="submit" class="btn" disabled={s.m.locked || !typed.chosen}>
          Add Crate
        </button>
      </form>
      <form
        class="rust-add"
        onSubmit={event => {
          event.preventDefault();
          s.addMember(typed.path);
          typed.setPath('');
        }}
      >
        <input
          class="in"
          aria-label="Folder of the new member"
          placeholder="As crates/* or tools/import"
          value={typed.path}
          disabled={s.m.locked}
          onInput={event => {
            typed.setPath(event.currentTarget.value);
          }}
        />
        <button type="submit" class="btn" disabled={s.m.locked || !typed.path.trim()}>
          Add Folder
        </button>
      </form>
    </>
  );
};

const RESOLVES: Readonly<Record<string, string>> = { 3: 'edition 2024', 2: 'edition 2021', 1: 'older editions' };

const Shared = ({ s }: { s: RustSolutionView }): VNode => {
  const resolver = s.m.read?.workspace?.resolver ?? '';
  return (
    <>
      <label class="fl">
        <span>Resolver of the dependencies</span>
        <select
          class="in"
          value={resolver}
          disabled={s.m.locked}
          onChange={event => {
            s.setResolver(event.currentTarget.value);
          }}
        >
          {resolver ? null : <option value="">Not set</option>}
          {RESOLVERS.map(one => (
            <option key={one} value={one}>
              {one} ({RESOLVES[one]})
            </option>
          ))}
        </select>
      </label>
      <p class="rust-none">A crate of the workspace takes each of these with From the workspace on its Package page.</p>
      <FieldsPage m={s.m} owner="workspace" fields={s.m.read?.workspace?.fields ?? {}} />
    </>
  );
};

export const RustSolution = (props: RustSolutionShown): VNode => {
  const s = useRustSolution(props);
  const { d, m } = s;
  if (!m.read) {
    return <div class="tool rust"></div>;
  }
  return (
    <div class="tool rust">
      <RunBar d={d} />
      <TabStrip label="Solution">
        {PAGES.map(page => (
          <Tab
            key={page}
            on={d.page === page}
            choose={() => {
              d.choosePage(page);
            }}
          >
            {page}
          </Tab>
        ))}
      </TabStrip>
      {d.page === 'Output' ? (
        <OutputPane lines={d.runs.output} clear={d.runs.clear} />
      ) : (
        <div class="scroll">
          <div class="form">
            {m.unreadable ? (
              <p class="rust-none">{m.unreadable} Open it as text to put it right.</p>
            ) : d.page === 'Members' ? (
              <Members s={s} />
            ) : d.page === 'Shared' ? (
              <Shared s={s} />
            ) : (
              <DependenciesPage m={m} owner="workspace" dependencies={m.read.workspace?.dependencies ?? []} />
            )}
          </div>
        </div>
      )}
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ RustSolution });
