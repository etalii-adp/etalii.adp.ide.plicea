/* What the pages of a Cargo.toml look like in the designer of a Rust workspace and that of a crate: the fields of the
   package, or of what a workspace gives its crates, and the dependencies, each with where it comes from (crates.io by
   its versions, a folder, a git repository or the workspace), its features and what it is needed for. A field is set
   when it is left or its choice changes. The file is read and changed through manifest.ts (useManifest). */
import type { VNode } from 'preact';
import {
  AddButton,
  type Column,
  Listing,
  Note,
  RemoveButton,
} from '../../../../libraries/library-code-designer/0.0.1/client/public';
import {
  EDITIONS,
  FIELDS,
  SHARED_FIELDS,
  USES,
  type CargoDependency,
  type CargoField,
  type CargoFields,
  type CargoUse,
} from '../cargo-fields';
import {
  inheritField,
  moveDependency,
  removeDependency,
  setDependency,
  setField,
  type CargoOwner,
  type CargoPlace,
  type DependencyChange,
} from '../cargo-toml';
import { useTypedDependency, wordsOf, type ManifestView, type Source } from './manifest';

const LABELS: Readonly<Record<CargoField, readonly [label: string, placeholder: string]>> = {
  name: ['Name', 'As meter-readings'],
  version: ['Version', 'As 1.0.0'],
  edition: ['Edition', ''],
  'rust-version': ['Oldest Rust', 'As 1.85'],
  description: ['Description', ''],
  license: ['Licence (SPDX)', 'As Apache-2.0'],
  repository: ['Repository address', ''],
};

/** The fields of a package, each its own or taken from the workspace, or those a workspace gives its crates. */
export const FieldsPage = ({
  m,
  owner,
  fields,
  inherited = [],
}: {
  m: ManifestView;
  owner: CargoOwner;
  fields: CargoFields;
  inherited?: readonly CargoField[] | undefined;
}): VNode => (
  <>
    <h3>{owner === 'package' ? 'Package' : 'Shared by the crates'}</h3>
    {(owner === 'package' ? FIELDS : SHARED_FIELDS).map(field => {
      const [label, placeholder] = LABELS[field];
      const value = fields[field] ?? '';
      const taken = inherited.includes(field);
      const set = (now: string): void => {
        if (now.trim() !== value) {
          m.edit(text => setField(text, owner, field, now));
        }
      };
      return (
        <div class={owner === 'package' ? 'cd-field' : undefined} key={field}>
          <label class="fl">
            <span>{label}</span>
            {field === 'edition' ? (
              <select
                class="in"
                value={value}
                disabled={m.locked || taken}
                onChange={event => {
                  set(event.currentTarget.value);
                }}
              >
                <option value="">{taken ? 'From the workspace' : 'Not set'}</option>
                {EDITIONS.map(one => (
                  <option key={one} value={one}>
                    Rust {one}
                  </option>
                ))}
              </select>
            ) : (
              <input
                class="in"
                value={value}
                placeholder={taken ? 'From the workspace' : placeholder}
                disabled={m.locked || taken}
                onChange={event => {
                  set(event.currentTarget.value);
                }}
              />
            )}
          </label>
          {owner === 'package' && field !== 'name' ? (
            <label class="cd-tick">
              <input
                type="checkbox"
                checked={taken}
                disabled={m.locked}
                onChange={() => {
                  m.edit(text => (taken ? setField(text, owner, field, '') : inheritField(text, field)));
                }}
              />
              From the workspace
            </label>
          ) : null}
        </div>
      );
    })}
  </>
);

const USE_WORDS: Readonly<Record<CargoUse, string>> = { run: 'Running it', test: 'Testing it', build: 'Building it' };
const SOURCES: ReadonlyArray<readonly [Source, string, string]> = [
  ['version', 'crates.io', 'Its versions, as 1.0'],
  ['path', 'A folder', 'Its folder, as ../meter-readings'],
  ['git', 'A git repository', 'Its address, as https://github.com/serde-rs/serde'],
  ['workspace', 'The workspace', ''],
];
/* where a dependency comes from, and what says it */
const sourceOf = (one: CargoDependency): readonly [Source, string] =>
  one.inherited
    ? ['workspace', '']
    : one.path
      ? ['path', one.path]
      : one.git
        ? ['git', one.git]
        : ['version', one.version];
const changeTo = (source: Source, value: string): DependencyChange =>
  source === 'workspace' ? { inherited: true } : { [source]: value };

const Row = ({ m, one, owner }: { m: ManifestView; one: CargoDependency; owner: CargoOwner }): VNode => {
  const [source, value] = sourceOf(one);
  const place: CargoPlace = owner === 'workspace' ? 'workspace' : one.use;
  /* one of a platform alone is shown, and changed as text */
  const locked = m.locked || one.platform !== undefined;
  const features = one.features.join(', ');
  return (
    <tr>
      <td>
        {one.name}
        {one.optional ? <span class="cd-dim"> optional</span> : null}
        {one.platform === undefined ? null : <span class="cd-dim"> {one.platform}</span>}
      </td>
      <td>{SOURCES.find(([name]) => name === source)?.[1]}</td>
      <td>
        {source === 'workspace' ? null : (
          <input
            class="in"
            aria-label={`Where ${one.name} comes from`}
            value={value}
            disabled={locked}
            onChange={event => {
              const now = event.currentTarget.value;
              if (now.trim() && now.trim() !== value) {
                m.edit(text => setDependency(text, place, one.name, changeTo(source, now)));
              }
            }}
          />
        )}
      </td>
      <td>
        <input
          class="in"
          aria-label={`Features of ${one.name}`}
          value={features}
          disabled={locked}
          onChange={event => {
            const now = wordsOf(event.currentTarget.value);
            if (now.join(', ') !== features) {
              m.edit(text => setDependency(text, place, one.name, { features: now }));
            }
          }}
        />
      </td>
      {owner === 'workspace' ? null : (
        <td>
          <select
            class="in"
            aria-label={`What ${one.name} is needed for`}
            value={one.use}
            disabled={locked}
            onChange={event => {
              const to = USES.find(use => use === event.currentTarget.value);
              if (to) {
                m.edit(text => moveDependency(text, one.name, one.use, to));
              }
            }}
          >
            {USES.map(use => (
              <option key={use} value={use}>
                {USE_WORDS[use]}
              </option>
            ))}
          </select>
        </td>
      )}
      <td>
        <RemoveButton
          name={one.name}
          disabled={locked}
          remove={() => {
            m.edit(text => removeDependency(text, place, one.name));
          }}
        />
      </td>
    </tr>
  );
};

/* the columns of the dependencies; those of a workspace do not say what they are needed for */
const SHARED_COLUMNS: readonly Column[] = ['name', 'source', 'value', 'value', 'act'];
const COLUMNS: readonly Column[] = ['name', 'source', 'value', 'value', 'use', 'act'];

/** The dependencies of a package, or those a workspace has for its crates. */
export const DependenciesPage = ({
  m,
  owner,
  dependencies,
}: {
  m: ManifestView;
  owner: CargoOwner;
  dependencies: readonly CargoDependency[];
}): VNode => {
  const typed = useTypedDependency();
  const sources = SOURCES.filter(([source]) => owner === 'package' || source !== 'workspace');
  const ready = !!typed.name.trim() && (typed.source === 'workspace' || !!typed.value.trim());
  return (
    <>
      <h3>Dependencies</h3>
      <Listing columns={owner === 'workspace' ? SHARED_COLUMNS : COLUMNS}>
        {dependencies.length ? (
          <table class="grid cd-grid">
            <thead>
              <tr>
                <th>Crate</th>
                <th>Comes from</th>
                <th></th>
                <th>Features</th>
                {owner === 'workspace' ? null : <th>Needed for</th>}
                <th></th>
              </tr>
            </thead>
            <tbody>
              {dependencies.map(one => (
                <Row key={`${one.platform ?? ''}:${one.use}:${one.name}`} m={m} one={one} owner={owner} />
              ))}
            </tbody>
          </table>
        ) : (
          <Note>
            {owner === 'workspace'
              ? 'None yet: a crate named here once is taken by every crate of the workspace that asks for it.'
              : 'It depends on no crate.'}
          </Note>
        )}
        <form
          class="cd-add"
          onSubmit={event => {
            event.preventDefault();
            const place = owner === 'workspace' ? 'workspace' : (USES.find(use => use === typed.use) ?? 'run');
            m.edit(text => setDependency(text, place, typed.name, changeTo(typed.source, typed.value)));
            typed.setName('');
            typed.setValue('');
          }}
        >
          <input
            class="in"
            aria-label="Crate to depend on"
            placeholder="As serde"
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
              typed.setSource(sources.find(([source]) => source === event.currentTarget.value)?.[0] ?? 'version');
            }}
          >
            {sources.map(([source, label]) => (
              <option key={source} value={source}>
                {label}
              </option>
            ))}
          </select>
          {typed.source === 'workspace' ? (
            <span class="cd-double"></span>
          ) : (
            <input
              class="in cd-double"
              aria-label="Its versions, folder or address"
              placeholder={sources.find(([source]) => source === typed.source)?.[2]}
              value={typed.value}
              disabled={m.locked}
              onInput={event => {
                typed.setValue(event.currentTarget.value);
              }}
            />
          )}
          {owner === 'workspace' ? null : (
            <select
              class="in"
              aria-label="What it is needed for"
              value={typed.use}
              disabled={m.locked}
              onChange={event => {
                typed.setUse(event.currentTarget.value);
              }}
            >
              {USES.map(use => (
                <option key={use} value={use}>
                  {USE_WORDS[use]}
                </option>
              ))}
            </select>
          )}
          <AddButton what="dependency" disabled={m.locked || !ready} />
        </form>
      </Listing>
    </>
  );
};
