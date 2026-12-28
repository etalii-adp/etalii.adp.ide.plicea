/* What the pages of a package.json look like in the designer of a Node.js solution and that of a Node.js project, as WebStorm's
   and Visual Studio Code's views of a package.json lay them out: Package (its name, version, description and type),
   Scripts (each with its command and a Run beside it) and Dependencies (what it depends on, and what only its development
   needs). A field is set when it is left or its choice changes. Everything this draws is worked out in package.ts
   (usePackage). */
import { Dropdown } from '../../../../../core/client/portal/tool/kit';
import type { VNode } from 'preact';
import {
  AddButton,
  Listing,
  Note,
  RemoveButton,
} from '../../../../libraries/library-code-designer/0.0.1/client/public';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { useTypedPackage, type PackageView } from './package';

export const PackagePage = ({ p }: { p: PackageView }): VNode => (
  <>
    <h3>Package</h3>
    <label class="fl">
      <span>Name</span>
      <input
        class="in"
        value={p.read?.name ?? ''}
        placeholder="As @atlas/outages"
        disabled={p.locked}
        onChange={event => {
          p.setField('name', event.currentTarget.value);
        }}
      />
    </label>
    <label class="fl">
      <span>Version</span>
      <input
        class="in"
        value={p.read?.version ?? ''}
        placeholder="As 1.0.0"
        disabled={p.locked}
        onChange={event => {
          p.setField('version', event.currentTarget.value);
        }}
      />
    </label>
    <label class="fl">
      <span>Description</span>
      <input
        class="in"
        value={p.read?.description ?? ''}
        disabled={p.locked}
        onChange={event => {
          p.setField('description', event.currentTarget.value);
        }}
      />
    </label>
    <Note>
      {p.read?.type === 'module' ? 'Its files are ES modules (type module).' : 'Its .js files are CommonJS.'}
      {p.read?.private ? ' It is private: npm does not publish it.' : ''}
    </Note>
  </>
);

export const ScriptsPage = ({ p, run }: { p: PackageView; run: (script: string) => void }): VNode => {
  const typed = useTypedPackage();
  const scripts = p.read?.scripts ?? [];
  return (
    <>
      <h3>Scripts</h3>
      <Listing columns={['name', 'value', 'act', 'act']}>
        {scripts.length ? (
          <table class="grid cd-grid">
            <thead>
              <tr>
                <th>Script</th>
                <th>Command</th>
                <th></th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {scripts.map(one => (
                <tr key={one.name}>
                  <td>{one.name}</td>
                  <td>
                    <input
                      class="in"
                      aria-label={`Command of ${one.name}`}
                      value={one.command}
                      disabled={p.locked}
                      onChange={event => {
                        p.setScript(one.name, event.currentTarget.value);
                      }}
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      class="btn"
                      title={`Run ${one.name}`}
                      onClick={() => {
                        run(one.name);
                      }}
                    >
                      {ico('play', 'c-green')}
                      Run
                    </button>
                  </td>
                  <td>
                    <RemoveButton
                      name={one.name}
                      disabled={p.locked}
                      remove={() => {
                        p.removeScript(one.name);
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Note>No scripts yet: add one below, as build with tsc -b.</Note>
        )}
        <form
          class="cd-add"
          onSubmit={event => {
            event.preventDefault();
            p.setScript(typed.script, typed.command);
            typed.setScriptName('');
            typed.setCommand('');
          }}
        >
          <input
            class="in"
            aria-label="Name of the new script"
            placeholder="As start"
            value={typed.script}
            disabled={p.locked}
            onInput={event => {
              typed.setScriptName(event.currentTarget.value);
            }}
          />
          <input
            class="in"
            aria-label="Command of the new script"
            placeholder="As node src/main.ts"
            value={typed.command}
            disabled={p.locked}
            onInput={event => {
              typed.setCommand(event.currentTarget.value);
            }}
          />
          <AddButton what="script" disabled={p.locked || !typed.script.trim() || !typed.command.trim()} />
        </form>
      </Listing>
    </>
  );
};

export const DependenciesPage = ({ p }: { p: PackageView }): VNode => {
  const typed = useTypedPackage();
  const dependencies = p.read?.dependencies ?? [];
  return (
    <>
      <h3>Dependencies</h3>
      <Listing columns={['name', 'value', 'use', 'act']}>
        {dependencies.length ? (
          <table class="grid cd-grid">
            <thead>
              <tr>
                <th>Package</th>
                <th>Versions</th>
                <th>Needed for</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {dependencies.map(one => (
                <tr key={one.name}>
                  <td>{one.name}</td>
                  <td>
                    <input
                      class="in"
                      aria-label={`Versions of ${one.name}`}
                      value={one.range}
                      disabled={p.locked}
                      onChange={event => {
                        p.setDependency(one.name, event.currentTarget.value, one.dev);
                      }}
                    />
                  </td>
                  <td>
                    <Dropdown
                      aria-label={`What ${one.name} is needed for`}
                      value={one.dev ? 'dev' : 'run'}
                      disabled={p.locked}
                      onChange={event => {
                        p.setDependency(one.name, one.range, event.currentTarget.value === 'dev');
                      }}
                    >
                      <option value="run">Running it</option>
                      <option value="dev">Developing it</option>
                    </Dropdown>
                  </td>
                  <td>
                    <RemoveButton
                      name={one.name}
                      disabled={p.locked}
                      remove={() => {
                        p.removeDependency(one.name);
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Note>It depends on no package.</Note>
        )}
        <form
          class="cd-add"
          onSubmit={event => {
            event.preventDefault();
            p.setDependency(typed.dependency, typed.range, typed.dev);
            typed.setDependencyName('');
            typed.setRange('');
          }}
        >
          <input
            class="in"
            aria-label="Package to depend on"
            placeholder="As typescript"
            value={typed.dependency}
            disabled={p.locked}
            onInput={event => {
              typed.setDependencyName(event.currentTarget.value);
            }}
          />
          <input
            class="in"
            aria-label="Its versions"
            placeholder="As ^5.7.0"
            value={typed.range}
            disabled={p.locked}
            onInput={event => {
              typed.setRange(event.currentTarget.value);
            }}
          />
          <Dropdown
            aria-label="What it is needed for"
            value={typed.dev ? 'dev' : 'run'}
            disabled={p.locked}
            onChange={event => {
              typed.setDev(event.currentTarget.value === 'dev');
            }}
          >
            <option value="run">Running it</option>
            <option value="dev">Developing it</option>
          </Dropdown>
          <AddButton what="dependency" disabled={p.locked || !typed.dependency.trim() || !typed.range.trim()} />
        </form>
      </Listing>
      <Note>Install puts what is added here in node_modules.</Note>
    </>
  );
};
