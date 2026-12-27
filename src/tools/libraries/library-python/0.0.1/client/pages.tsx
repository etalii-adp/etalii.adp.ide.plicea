/* What the pages of a pyproject.toml look like in the designer of a Python workspace and that of a project: the fields of
   the project, the packages it depends on, each with the versions that fit, where it comes from and what it is needed
   for, and the programs it installs. A field is set when it is left or its choice changes. The file is read and changed
   through manifest.ts (useManifest). */
import type { VNode } from 'preact';
import {
  AddButton,
  Listing,
  Note,
  RemoveButton,
} from '../../../../libraries/library-code-designer/0.0.1/client/public';
import {
  FIELDS,
  type PythonDependency,
  type PythonField,
  type PythonFields,
  type PythonSource,
  type PythonUse,
} from '../pyproject/python-fields';
import {
  moveDependency,
  removeDependency,
  removeScript,
  setDependency,
  setField,
  setScript,
  type DependencyChange,
} from '../pyproject';
import { useOf, useSaid } from '../pyproject/reading';
import { useTypedDependency, useTypedScript, type ManifestView } from './manifest';

const LABELS: Readonly<Record<PythonField, readonly [label: string, placeholder: string]>> = {
  name: ['Name', 'As atlas-readings'],
  version: ['Version', 'As 1.0.0'],
  description: ['Description', ''],
  'requires-python': ['Python versions', 'As >=3.12'],
  readme: ['Readme', 'As README.md'],
  license: ['Licence (SPDX)', 'As Apache-2.0'],
};

/** The fields of a project. */
export const FieldsPage = ({ m, fields }: { m: ManifestView; fields: PythonFields }): VNode => (
  <>
    <h3>Project</h3>
    {FIELDS.map(field => {
      const [label, placeholder] = LABELS[field];
      const value = fields[field] ?? '';
      return (
        <label class="fl" key={field}>
          <span>{label}</span>
          <input
            class="in"
            value={value}
            placeholder={placeholder}
            disabled={m.locked}
            onChange={event => {
              const now = event.currentTarget.value;
              if (now.trim() !== value) {
                m.edit(text => setField(text, field, now));
              }
            }}
          />
        </label>
      );
    })}
  </>
);

const SOURCES: ReadonlyArray<readonly [Exclude<PythonSource, 'address'>, string, string]> = [
  ['index', 'PyPI', 'Its versions, as >=0.28'],
  ['workspace', 'The workspace', ''],
  ['path', 'A folder', 'Its folder, as ../atlas-readings'],
  ['git', 'A git repository', 'Its address, as https://github.com/encode/httpx'],
];
const sourceWords = (source: PythonSource): string => SOURCES.find(([name]) => name === source)?.[1] ?? 'An address';
/* what is said of a dependency by its source: the versions of one of an index, else where it comes from */
const changeTo = (source: PythonSource, value: string): DependencyChange =>
  source === 'index' ? { versions: value } : { source, from: value };

const Row = ({ m, one, uses }: { m: ManifestView; one: PythonDependency; uses: readonly PythonUse[] }): VNode => {
  const value = one.source === 'index' ? one.versions : one.from;
  return (
    <tr>
      <td>
        {one.name}
        {one.extras.length ? <span class="cd-dim"> with {one.extras.join(', ')}</span> : null}
        {one.marker ? <span class="cd-dim"> where {one.marker}</span> : null}
      </td>
      <td>{sourceWords(one.source)}</td>
      <td>
        {one.source === 'workspace' ? null : (
          <input
            class="in"
            aria-label={
              one.source === 'index' ? `The versions of ${one.name} that fit` : `Where ${one.name} comes from`
            }
            value={value}
            placeholder={one.source === 'index' ? 'Any version' : ''}
            disabled={m.locked || one.source === 'address'}
            onChange={event => {
              const now = event.currentTarget.value.trim();
              if (now !== value) {
                m.edit(text => setDependency(text, one.use, one.name, changeTo(one.source, now)));
              }
            }}
          />
        )}
      </td>
      <td>
        <select
          class="in"
          aria-label={`What ${one.name} is needed for`}
          value={one.use}
          disabled={m.locked}
          onChange={event => {
            const to = useOf(event.currentTarget.value);
            if (to) {
              m.edit(text => moveDependency(text, one.name, one.use, to));
            }
          }}
        >
          {uses.map(use => (
            <option key={use} value={use}>
              {useSaid(use)}
            </option>
          ))}
        </select>
      </td>
      <td>
        <RemoveButton
          name={one.name}
          disabled={m.locked}
          remove={() => {
            m.edit(text => removeDependency(text, one.use, one.name));
          }}
        />
      </td>
    </tr>
  );
};

/* the choices of a use that has no dependency yet, whose name is typed */
const NEW = { group: 'group', extra: 'extra' } as const;

/** The packages a project depends on, or those of the people who work on a workspace. */
export const DependenciesPage = ({ m }: { m: ManifestView }): VNode => {
  const read = m.read;
  const project = !!read?.fields;
  /* those there are, and the group uv installs for whoever works on it */
  const uses = [...new Set<PythonUse>([...(project ? (['run'] as const) : []), ...(read?.uses ?? []), 'group:dev'])];
  const typed = useTypedDependency(uses[0] ?? 'group:dev');
  const named = typed.use === NEW.group || typed.use === NEW.extra;
  const use = useOf(named ? `${typed.use}:${typed.group.trim()}` : typed.use);
  const ready =
    !!typed.name.trim() && !!use && (typed.source === 'index' || typed.source === 'workspace' || !!typed.value.trim());
  return (
    <>
      <h3>Dependencies</h3>
      <Listing columns={['name', 'source', 'value', 'use', 'act']}>
        {read?.dependencies.length ? (
          <table class="grid cd-grid">
            <thead>
              <tr>
                <th>Package</th>
                <th>Comes from</th>
                <th></th>
                <th>Needed for</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {read.dependencies.map(one => (
                <Row key={`${one.use}:${one.text}`} m={m} one={one} uses={uses} />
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
            if (use) {
              m.edit(text => setDependency(text, use, typed.name, changeTo(typed.source, typed.value)));
              typed.setName('');
              typed.setValue('');
            }
          }}
        >
          <input
            class="in"
            aria-label="Package to depend on"
            placeholder="As httpx"
            value={typed.name}
            disabled={m.locked}
            onInput={event => {
              typed.setName(event.currentTarget.value);
            }}
          />
          <select
            class="in"
            aria-label="Where it comes from"
            value={typed.source}
            disabled={m.locked}
            onChange={event => {
              typed.setSource(SOURCES.find(([source]) => source === event.currentTarget.value)?.[0] ?? 'index');
            }}
          >
            {SOURCES.map(([source, label]) => (
              <option key={source} value={source}>
                {label}
              </option>
            ))}
          </select>
          {typed.source === 'workspace' ? (
            <span></span>
          ) : (
            <input
              class="in"
              aria-label="Its versions, folder or address"
              placeholder={SOURCES.find(([source]) => source === typed.source)?.[2]}
              value={typed.value}
              disabled={m.locked}
              onInput={event => {
                typed.setValue(event.currentTarget.value);
              }}
            />
          )}
          <select
            class="in"
            aria-label="What it is needed for"
            value={typed.use}
            disabled={m.locked}
            onChange={event => {
              typed.setUse(event.currentTarget.value);
            }}
          >
            {uses.map(one => (
              <option key={one} value={one}>
                {useSaid(one)}
              </option>
            ))}
            <option value={NEW.group}>A new group</option>
            {project ? <option value={NEW.extra}>A new extra</option> : null}
          </select>
          {named ? (
            <input
              class="in cd-below"
              aria-label={`Name of the new ${typed.use}`}
              placeholder={typed.use === NEW.group ? 'As docs' : 'As plot'}
              value={typed.group}
              disabled={m.locked}
              onInput={event => {
                typed.setGroup(event.currentTarget.value);
              }}
            />
          ) : null}
          <AddButton what="dependency" disabled={m.locked || !ready} />
        </form>
      </Listing>
    </>
  );
};

/** The programs a project installs, each with the function it calls. */
export const ProgramsPage = ({ m }: { m: ManifestView }): VNode => {
  const typed = useTypedScript();
  const scripts = m.read?.scripts ?? [];
  return (
    <>
      <h3>Programs it installs</h3>
      <Listing columns={['name', 'value', 'act']}>
        {scripts.length ? (
          <table class="grid cd-grid">
            <thead>
              <tr>
                <th>Program</th>
                <th>Calls</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {scripts.map(one => (
                <tr key={one.name}>
                  <td>
                    {one.name}
                    {one.windowed ? <span class="cd-dim"> with windows of its own</span> : null}
                  </td>
                  <td>
                    <input
                      class="in"
                      aria-label={`What ${one.name} calls`}
                      value={one.target}
                      disabled={m.locked}
                      onChange={event => {
                        const now = event.currentTarget.value.trim();
                        if (now !== one.target) {
                          m.edit(text => setScript(text, one.name, now, one.windowed));
                        }
                      }}
                    />
                  </td>
                  <td>
                    <RemoveButton
                      name={one.name}
                      disabled={m.locked}
                      remove={() => {
                        m.edit(text => removeScript(text, one.name));
                      }}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <Note>
            It installs no program. A package with a __main__.py, and a main.py beside the pyproject.toml, are run as
            they are.
          </Note>
        )}
        <form
          class="cd-add"
          onSubmit={event => {
            event.preventDefault();
            m.edit(text => setScript(text, typed.name, typed.target));
            typed.setName('');
            typed.setTarget('');
          }}
        >
          <input
            class="in"
            aria-label="Name of the new program"
            placeholder="As atlas-readings"
            value={typed.name}
            disabled={m.locked}
            onInput={event => {
              typed.setName(event.currentTarget.value);
            }}
          />
          <input
            class="in"
            aria-label="What the new program calls"
            placeholder="As atlas_readings.cli:main"
            value={typed.target}
            disabled={m.locked}
            onInput={event => {
              typed.setTarget(event.currentTarget.value);
            }}
          />
          <AddButton what="program" disabled={m.locked || !typed.name.trim() || !typed.target.trim()} />
        </form>
      </Listing>
      {scripts.length && !m.read?.packaged ? (
        <Note>They are installed once the pyproject.toml has a [build-system]; until then they run here alone.</Note>
      ) : null}
    </>
  );
};
