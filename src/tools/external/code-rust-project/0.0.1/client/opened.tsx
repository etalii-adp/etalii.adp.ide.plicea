/* What a Rust project's designer looks like: the bar of actions at the top, the tabs of its pages under it (Package,
   Dependencies, Features, Output), and the page that is chosen as tables and forms, the way RustRover shows a
   Cargo.toml. A field is set when it is left or its choice changes. Everything this draws is worked out in opened.ts
   (useRustProject); the bar, the fields, the dependencies and the output are library-rust's, which the Rust Solution
   shows too. */
import type { VNode } from 'preact';
import { Tab, TabStrip } from '../../../../../core/client/common/tool/kit';
import {
  DependenciesPage,
  FieldsPage,
  OutputPane,
  RunBar,
  useTypedFeature,
} from '../../../../libraries/library-rust/0.0.1/client/public';
import { PAGES, useRustProject, viewWith, type RustProjectShown, type RustProjectView } from './opened';

const Features = ({ s }: { s: RustProjectView }): VNode => {
  const typed = useTypedFeature();
  const { locked } = s.m;
  return (
    <>
      <h3>Features</h3>
      {s.features.length ? (
        <table class="grid rust-grid">
          <thead>
            <tr>
              <th>Feature</th>
              <th>Turns on</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {s.features.map(one => {
              const enables = one.enables.join(', ');
              return (
                <tr key={one.name}>
                  <td>{one.name}</td>
                  <td>
                    <input
                      class="in"
                      aria-label={`What ${one.name} turns on`}
                      value={enables}
                      disabled={locked}
                      onChange={event => {
                        if (event.currentTarget.value.trim() !== enables) {
                          s.setFeature(one.name, event.currentTarget.value);
                        }
                      }}
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      class="btn"
                      disabled={locked}
                      onClick={() => {
                        s.removeFeature(one.name);
                      }}
                    >
                      Remove
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <p class="rust-none">It has no features.</p>
      )}
      <form
        class="rust-add"
        onSubmit={event => {
          event.preventDefault();
          s.setFeature(typed.name, typed.enables);
          typed.setName('');
          typed.setEnables('');
        }}
      >
        <input
          class="in"
          aria-label="Name of the new feature"
          placeholder="As default"
          value={typed.name}
          disabled={locked}
          onInput={event => {
            typed.setName(event.currentTarget.value);
          }}
        />
        <input
          class="in"
          aria-label="What the new feature turns on"
          placeholder="As text, dep:serde"
          value={typed.enables}
          disabled={locked}
          onInput={event => {
            typed.setEnables(event.currentTarget.value);
          }}
        />
        <button type="submit" class="btn" disabled={locked || !typed.name.trim()}>
          Add Feature
        </button>
      </form>
    </>
  );
};

export const RustProject = (props: RustProjectShown): VNode => {
  const s = useRustProject(props);
  const { d, m } = s;
  if (!m.read) {
    return <div class="tool rust"></div>;
  }
  return (
    <div class="tool rust">
      <RunBar d={d} />
      <TabStrip label="Crate">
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
            ) : d.page === 'Package' ? (
              <FieldsPage
                m={m}
                owner="package"
                fields={m.read.package?.fields ?? {}}
                inherited={m.read.package?.inherited}
              />
            ) : d.page === 'Dependencies' ? (
              <DependenciesPage m={m} owner="package" dependencies={m.read.dependencies} />
            ) : (
              <Features s={s} />
            )}
          </div>
        </div>
      )}
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ RustProject });
