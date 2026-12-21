/* What a .NET project's designer looks like: the bar of actions at the top, the tabs of its pages under it (Application,
   Build, Package, References, Output), and the page that is chosen as a form of labelled fields, the way Visual Studio's
   project property pages lay a project out. A field is set when it is left or its choice changes. Everything this
   draws is worked out in opened.ts (useNetProject). */
import type { VNode } from 'preact';
import { Tab, TabStrip } from '../../../../../core/client/common/tool/kit';
import { OutputPane, RunBar } from '../../../../libraries/library-dotnet/0.0.1/client/public';
import {
  IMPLICIT_USINGS,
  NULLABLES,
  OUTPUT_TYPES,
  PACKAGE_FIELDS,
  PAGES,
  useAdding,
  useNetProject,
  viewWith,
  type NetProjectShown,
  type NetProjectView,
} from './opened';
import { present } from '../../../../../core/platform/present';

/* a field of text, set when it is left */
const Text = ({
  p,
  name,
  label,
  placeholder,
}: {
  p: NetProjectView;
  name: string;
  label: string;
  placeholder?: string;
}): VNode => (
  <label class="fl">
    <span>{label}</span>
    <input
      class="in"
      name={name}
      value={p.value(name)}
      placeholder={placeholder}
      disabled={p.locked}
      onChange={event => {
        p.set(name, event.currentTarget.value.trim());
      }}
    />
  </label>
);
/* a field of one of a list */
const Choice = ({
  p,
  name,
  label,
  choices,
}: {
  p: NetProjectView;
  name: string;
  label: string;
  choices: ReadonlyArray<readonly [string, string]>;
}): VNode => (
  <label class="fl">
    <span>{label}</span>
    <select
      class="in"
      name={name}
      value={p.value(name)}
      disabled={p.locked}
      onChange={event => {
        p.set(name, event.currentTarget.value);
      }}
    >
      {choices.map(([value, said]) => (
        <option key={value} value={value}>
          {said}
        </option>
      ))}
    </select>
  </label>
);
/* a tick, which writes true or takes the property away */
const Tick = ({ p, name, label }: { p: NetProjectView; name: string; label: string }): VNode => (
  <label class="fl">
    <span>{label}</span>
    <input
      type="checkbox"
      name={name}
      checked={p.tick(name)}
      disabled={p.locked}
      onChange={event => {
        p.set(name, event.currentTarget.checked ? 'true' : '');
      }}
    />
  </label>
);

const Application = ({ p }: { p: NetProjectView }): VNode => (
  <>
    <h3>General</h3>
    <Text p={p} name="AssemblyName" label="Assembly name" placeholder="The name of the project file" />
    <Text p={p} name="RootNamespace" label="Root namespace" placeholder="The assembly name" />
    <label class="fl">
      <span>Output type</span>
      <select
        class="in"
        name="OutputType"
        value={p.outputType}
        disabled={p.locked}
        onChange={event => {
          p.set('OutputType', event.currentTarget.value === 'Library' ? '' : event.currentTarget.value);
        }}
      >
        {OUTPUT_TYPES.map(([value, said]) => (
          <option key={value} value={value}>
            {said}
          </option>
        ))}
      </select>
    </label>
    {p.several ? (
      <label class="fl">
        <span>Target frameworks</span>
        <input
          class="in"
          name="TargetFrameworks"
          value={p.frameworks.join(';')}
          disabled={p.locked}
          onChange={event => {
            p.setFrameworks(event.currentTarget.value);
          }}
        />
      </label>
    ) : (
      <label class="fl">
        <span>Target framework</span>
        <select
          class="in"
          name="TargetFramework"
          value={p.frameworks[0] ?? ''}
          disabled={p.locked}
          onChange={event => {
            p.setFrameworks(event.currentTarget.value);
          }}
        >
          {p.frameworks.length ? null : <option value="">Choose a framework</option>}
          {p.frameworkChoices.map(one => (
            <option key={one} value={one}>
              {one}
            </option>
          ))}
        </select>
      </label>
    )}
    <Text p={p} name="StartupObject" label="Startup object" placeholder="Found by the compiler" />
    <h3>Windows</h3>
    <Tick p={p} name="UseWindowsForms" label="Uses Windows Forms" />
    <Tick p={p} name="UseWPF" label="Uses WPF" />
    <Tick p={p} name="EnableWindowsTargeting" label="Builds on any system" />
    <Text p={p} name="ApplicationIcon" label="Application icon" placeholder="A .ico file beside the project" />
  </>
);

const Build = ({ p }: { p: NetProjectView }): VNode => (
  <>
    <h3>Language</h3>
    <Choice p={p} name="Nullable" label="Nullable reference types" choices={NULLABLES} />
    <Choice p={p} name="ImplicitUsings" label="Implicit usings" choices={IMPLICIT_USINGS} />
    <Text p={p} name="LangVersion" label="Language version" placeholder="The framework's default, as latest" />
    <Tick p={p} name="AllowUnsafeBlocks" label="Allows unsafe code" />
    <h3>Compiling</h3>
    <Text p={p} name="DefineConstants" label="Conditional symbols" placeholder="As TRACE;FEATURE_X" />
    <Tick p={p} name="TreatWarningsAsErrors" label="Warnings are errors" />
    <Text p={p} name="WarningLevel" label="Warning level" placeholder="The framework's default" />
    <Text p={p} name="NoWarn" label="Warnings left out" placeholder="As CS1591;CA2007" />
    <Tick p={p} name="GenerateDocumentationFile" label="Writes a documentation file" />
    <h3>Output</h3>
    <Text p={p} name="OutputPath" label="Output folder" placeholder="bin\" />
    <Tick p={p} name="Deterministic" label="Deterministic" />
  </>
);

const Package = ({ p }: { p: NetProjectView }): VNode => (
  <>
    <h3>NuGet package</h3>
    <Tick p={p} name="IsPackable" label="Can be packed" />
    <Tick p={p} name="GeneratePackageOnBuild" label="Packed on every build" />
    {PACKAGE_FIELDS.map(([name, label]) => (
      <Text key={name} p={p} name={name} label={label} />
    ))}
  </>
);

const References = ({ p }: { p: NetProjectView }): VNode => {
  const { name, setName, version, setVersion, chosen, choose } = useAdding();
  const project = present(p.project, 'p.project');
  return (
    <>
      <h3>NuGet packages</h3>
      {project.packages.length ? (
        <table class="grid net-grid">
          <thead>
            <tr>
              <th>Package</th>
              <th>Version</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {project.packages.map(one => (
              <tr key={one.name}>
                <td>{one.name}</td>
                <td>
                  <input
                    class="in"
                    aria-label={`Version of ${one.name}`}
                    value={one.version ?? ''}
                    placeholder="Set centrally"
                    disabled={p.locked}
                    onChange={event => {
                      p.setVersion(one.name, event.currentTarget.value);
                    }}
                  />
                </td>
                <td>
                  <button
                    type="button"
                    class="btn"
                    disabled={p.locked}
                    onClick={() => {
                      p.removePackage(one.name);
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
        <p class="net-none">No packages.</p>
      )}
      <form
        class="net-add"
        onSubmit={event => {
          event.preventDefault();
          p.addPackage(name, version);
          setName('');
          setVersion('');
        }}
      >
        <input
          class="in"
          aria-label="Package id"
          placeholder="Package id, as Serilog"
          value={name}
          disabled={p.locked}
          onInput={event => {
            setName(event.currentTarget.value);
          }}
        />
        <input
          class="in"
          aria-label="Package version"
          placeholder="Version"
          value={version}
          disabled={p.locked}
          onInput={event => {
            setVersion(event.currentTarget.value);
          }}
        />
        <button type="submit" class="btn" disabled={p.locked || !name.trim()}>
          Add Package
        </button>
      </form>
      <h3>Project references</h3>
      {project.projects.length ? (
        <table class="grid net-grid">
          <tbody>
            {project.projects.map(one => (
              <tr key={one.path}>
                <td>
                  <button
                    type="button"
                    class="lnk"
                    onClick={() => {
                      p.openReference(one.path);
                    }}
                  >
                    {one.path}
                  </button>
                </td>
                <td>
                  <button
                    type="button"
                    class="btn"
                    disabled={p.locked}
                    onClick={() => {
                      p.removeReference(one.path);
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
        <p class="net-none">No project references.</p>
      )}
      <form
        class="net-add"
        onSubmit={event => {
          event.preventDefault();
          p.addReference(chosen);
          choose('');
        }}
      >
        <select
          class="in"
          aria-label="Project to reference"
          value={chosen}
          disabled={p.locked || !p.referable.length}
          onChange={event => {
            choose(event.currentTarget.value);
          }}
        >
          <option value="">{p.referable.length ? 'Choose a project' : 'No other projects in the hierarchy'}</option>
          {p.referable.map(one => (
            <option key={one.item.id} value={one.address}>
              {one.item.name} ({one.address})
            </option>
          ))}
        </select>
        <button type="submit" class="btn" disabled={p.locked || !chosen}>
          Add Reference
        </button>
      </form>
    </>
  );
};

export const NetProject = (props: NetProjectShown): VNode => {
  const p = useNetProject(props);
  if (!p.project) {
    return <div class="tool net"></div>;
  }
  return (
    <div class="tool net">
      <RunBar
        runs={p.runs}
        configurations={p.configurations}
        configuration={p.configuration}
        choose={p.chooseConfiguration}
        runnable={p.runnable}
        run={p.run}
        debug={p.debug}
      />
      <TabStrip label="Project properties">
        {PAGES.map(page => (
          <Tab
            key={page}
            on={p.page === page}
            choose={() => {
              p.choosePage(page);
            }}
          >
            {page}
          </Tab>
        ))}
      </TabStrip>
      {p.page === 'Output' ? (
        <OutputPane lines={p.runs.output} clear={p.runs.clear} />
      ) : (
        <div class="scroll">
          <div class="form">
            {p.unreadable ? (
              <p class="net-none">{p.unreadable} Open it as text to put it right.</p>
            ) : p.page === 'Application' ? (
              <Application p={p} />
            ) : p.page === 'Build' ? (
              <Build p={p} />
            ) : p.page === 'Package' ? (
              <Package p={p} />
            ) : (
              <References p={p} />
            )}
          </div>
        </div>
      )}
    </div>
  );
};

/* the tool, drawn with this template */
export const view = viewWith({ NetProject });
