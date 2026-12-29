/* The settings of the tools: which are on, which version, and what each asks. */
import { PAGES, type Setting } from './setting';
import { AGENT, FIXED, TOOLS_RELOAD, TOOL_KEY, TOOL_SETTING_KEY, TOOL_VERSIONS, TOOL_VERSION_KEY } from '../layered';
import type { Tag } from '../../../settings/use-fetch';
import { pageStorage, projectIfOpen } from '../../storage';
import type { FoundBy } from '../../../settings/tool-words';
import { portalIfSaid } from '../../window/portal';
import { toolKinds } from '../../kinds';
import { LOCATION_COLUMNS, LOCATION_KEYS, TOOL_LOCATIONS } from '../../app/tool-locations';
import { LATEST, LATEST_PREVIEW, chosenVersion } from '../../../../../loader/tool-sets';
import { compareVersions, needSaid } from '../../../../../loader/package-said';
import type { ToolSetting } from '../../../../contract/types';
import type { ToolNeed } from '../../../../../platform/kind';
import { TOOL_OWN_PREFIX, TOOL_SECRET_PREFIX } from '../../../../../storage/rules';
import { present } from '../../../../../platform/present';

/* every setting: the fixed ones, and two for the tool of each kind that opens in a tool of its own, as the catalogue
   the page read has them: whether it is used, and at which version, drawn on one row */
export const settings = (): readonly Setting[] => [
  ...FIXED,
  ...AGENT,
  ...TOOL_PLACES,
  /* every tool, by its label: whether it is used and at which version (Peter, 2026-12-21: every tool has a row) */
  ...toolRows()
    .filter(one => !takenOut(one.tool))
    .sort((one, other) => one.label.localeCompare(other.label))
    .flatMap(one => toolRow(one.name, one.label, one.tool)),
  ...toolSettings(),
];
/* the tag beside a tool's name, as the tool says it of itself (Peter, 2026-12-22), and what its tooltip says */
const TAGS_SAID: Readonly<Record<string, string>> = {
  showcase: 'This is an example tool: it shows what such a tool could look like, and does not do all of its work.',
  preview: 'This tool is a preview: it can be tried, and may still change a lot.',
  beta: 'This tool is in beta: it is nearly done, and may still have faults.',
};
function tagOf(tool: string): Tag | undefined {
  const tag = projectIfOpen()?.layers.toolTags[tool];
  return tag ? { name: tag, about: TAGS_SAID[tag] ?? `This tool is tagged "${tag}".` } : undefined;
}
/* What a tool is found by in the Structured view of Tools: what it says of itself, and what its kind says of it. A tool
   that says nothing, as one of a package made elsewhere may, is found by its name and its kind. */
export function foundByOf(name: string, tool: string): FoundBy {
  const said = projectIfOpen()?.layers.toolDiscoveries[tool];
  const { kinds, words } = pageStorage().catalogue;
  const kind = Object.values(kinds).find(one => one.name === name);
  const word = kind?.tool ? words[kind.tool] : undefined;
  const ending = endingOf(kind?.stored);
  return {
    purpose: said?.purpose ?? '',
    about: said?.about ?? '',
    keywords: said?.keywords ?? [],
    ...(word ? { word } : {}),
    ...(ending ? { ending } : {}),
    ...(kind ? { icon: kind.icon, colour: `c-${kind.colour}` } : {}),
  };
}
/* the ending, or the name, of the files a kind is kept as, where that says something of it: .adp is every tool's, and a
   folder of several files has no one ending */
function endingOf(stored: string | readonly string[] | undefined): string {
  const files = typeof stored === 'string' ? [stored] : (stored ?? []);
  const file = files.length === 1 ? (files[0] ?? '') : '';
  return file === '@' || file === '.adp' ? '' : file.replace(/^(?:\*|\.\/)/, '');
}
/* The row of a tool on Tools, the same for every tool: whether it is used, and at which version, beside each other.
   A tool is named by its kind, or, where it has none, by the name it is called (OSM Overpass). */
function toolRow(name: string, label: string, tool: string): Setting[] {
  return [
    {
      key: TOOL_KEY + name,
      page: PAGES.tools,
      label,
      kind: 'toggle',
      fallback: true,
      ...needsNote(tool || name),
      tag: tagOf(tool || name),
      foundBy: foundByOf(name, tool || name),
    },
    {
      key: TOOL_VERSION_KEY + name,
      page: PAGES.tools,
      label: `${label} version`,
      kind: 'choice',
      options: versionOptions(name, tool),
      fallback: TOOL_VERSIONS[0][0],
      beside: TOOL_KEY + name,
    },
  ];
}
/* Why a tool of a row of Tools is off here and cannot be switched on, in words: it does not run where Plicea does, or
   cannot run without a tool that does not; nothing where it can. */
export function notHereSaid(name: string, rows: ReturnType<typeof toolRows> = toolRows()): string {
  const tool = rows.find(one => one.name === name)?.tool;
  const opened = projectIfOpen();
  if (!tool || !opened?.layers.toolsOff.some(one => one.tool === tool && one.notHere)) {
    return '';
  }
  const places = opened.layers.toolPlaces[tool] ?? [];
  if (places.length === 1) {
    return places[0] === 'local'
      ? 'It runs in Plicea on your own computer alone, so it is off in the online version.'
      : 'It runs in the online version of Plicea alone, so it is off here.';
  }
  return 'It cannot run without a tool that does not run in this Plicea.';
}
/* whether a tool was taken out of the folder of Plicea's own tools: it is not there, so Tools does not list it */
const takenOut = (tool: string): boolean =>
  !!tool && !!projectIfOpen()?.layers.toolsOff.some(one => one.tool === tool && one.takenOut);
/* the tools without a kind that have settings of their own */
const namedTools = () => portalIfSaid()?.views.namedTools?.() ?? [];
/* The tools Settings > Tools has a row for, each by the name the levels say it by, its label and its folder: each kind
   that opens in a tool of its own, and each tool without a kind, as the program says them (ToolVersion.label and name:
   OSM Overpass by the name it is called, the xUnit tests and the libraries by their folders), or, where the program
   says none, those the page has with settings of their own. */
export function toolRows(): ReadonlyArray<{ name: string; label: string; tool: string }> {
  const rows = new Map<string, { name: string; label: string; tool: string }>();
  for (const kind of toolKinds()) {
    rows.set(kind.name, { name: kind.name, label: kind.label, tool: toolOf(kind.type ?? '') });
  }
  /* a tool with a tag has its row also where its kind opens as text or as a folder here */
  for (const kind of Object.values(pageStorage().catalogue.kinds)) {
    const tool = toolOf(kind.type ?? '');
    if (tagOf(tool)) {
      rows.set(kind.name, { name: kind.name, label: kind.label, tool });
    }
  }
  for (const one of projectIfOpen()?.layers.toolVersions ?? []) {
    if (one.name && one.label && !rows.has(one.name)) {
      rows.set(one.name, { name: one.name, label: one.label, tool: one.tool });
    }
  }
  for (const named of namedTools()) {
    if (!rows.has(named.name)) {
      rows.set(named.name, { name: named.name, label: named.label, tool: named.tool ?? '' });
    }
  }
  return [...rows.values()];
}
/* The tools that are on and cannot run without the tool of a row, by their labels: while any is, that tool cannot be
   switched off (Peter, 2026-12-21). isOn says of a row's name whether it is on, as the dialog holds it now. */
export function neededBy(
  name: string,
  isOn: (name: string) => boolean,
  rows: ReturnType<typeof toolRows> = toolRows(),
): readonly string[] {
  const tool = rows.find(one => one.name === name)?.tool;
  if (!tool) {
    return [];
  }
  const versions = projectIfOpen()?.layers.toolVersions ?? [];
  return rows
    .filter(
      one =>
        one.tool !== tool &&
        !takenOut(one.tool) &&
        isOn(one.name) &&
        versions.some(
          version =>
            version.tool === one.tool &&
            version.loaded &&
            version.needs.some(need => need.tool === tool && !need.optional),
        ),
    )
    .map(one => one.label)
    .sort((one, other) => one.localeCompare(other));
}
/* the places tools are found in, beside the ones Plicea comes with (src/core/storage/rules.ts): one list, which is kept
   as the two settings of its folders and its git repositories (tool-locations.ts), with Reload at its foot */
const TOOL_PLACES: readonly Setting[] = [
  {
    key: TOOL_LOCATIONS,
    page: PAGES.tools,
    label: 'Tool locations',
    about:
      'Where tools are found, beside the ones Plicea comes with: folders of the computer Plicea runs on, by their whole path, and git repositories, by their address. The folders are looked in first, then the repositories, each from the top. Reload looks at them again now, and loads anew every tool whose package was added, taken away or changed there, without a restart.',
    kind: 'entries',
    columns: LOCATION_COLUMNS,
    fallback: '',
  },
  ...LOCATION_KEYS.map((key): Setting => ({
    key,
    page: PAGES.tools,
    label: 'Tool locations',
    kind: 'lines',
    fallback: '',
    listedIn: TOOL_LOCATIONS,
  })),
  {
    key: TOOLS_RELOAD,
    page: PAGES.tools,
    label: 'Reload the tool locations',
    kind: 'button',
    fallback: '',
    placeholder: 'Reload',
    below: TOOL_LOCATIONS,
  },
];
/* What the tooltip on a tool's name on Tools says: the tool's id (its folder, as package.json and the needs of other
   tools name it; Peter, 2026-12-21), and what the version the project runs depends on (src/core/platform/kind.ts,
   ToolNeed): the tools it cannot run without, and those it works with where they are there, each with the versions of
   it that fit, where the program says what it runs. */
function needsNote(tool: string): { note?: string; tip: string } {
  const versions = projectIfOpen()?.layers.toolVersions ?? [];
  /* a version a level chose that is not run says why below the row, as the project's Problems do */
  const refused = versions.find(one => one.tool === tool && one.refused);
  const note = refused ? { note: `Not run: ${refused.version} ${refused.refused}` } : {};
  const running = versions.find(one => one.tool === tool && one.loaded);
  const id = `Tool id: ${tool}`;
  return { ...note, tip: running?.needs.length ? `${id}\n\n${needsTip(running.needs)}` : id };
}
/* the tools a tool needs, one to a line with the versions of it that fit, those it can do without after them: what the
   tooltip on its name on Tools says */
export function needsTip(needs: readonly ToolNeed[]): string {
  const listed = (optional: boolean): string[] =>
    needs.filter(one => !!one.optional === optional).map(need => needSaid(need));
  const required = listed(false);
  const optional = listed(true);
  return [
    ...(required.length ? ['Needs:', ...required] : []),
    ...(optional.length ? [...(required.length ? [''] : []), 'Optional:', ...optional] : []),
  ].join('\n');
}
/* What the version of the tool of a kind can be chosen at: Latest and Latest preview, each with the version it is now,
   and every version there is of the tool, newest first, with where it is. A version a level chose that is no longer
   found is listed as such. */
function versionOptions(kindName: string, tool: string): ReadonlyArray<readonly [string, string]> {
  const there = (projectIfOpen()?.layers.toolVersions ?? []).filter(one => one.tool === tool);
  if (!there.length) {
    return TOOL_VERSIONS;
  }
  const seen = new Set<string>();
  const versions = [...there]
    .sort((one, other) => compareVersions(other.version, one.version))
    .filter(one => !seen.has(one.version) && seen.add(one.version));
  const chosen = (['host', 'workspace', 'project'] as const)
    .map(level => projectIfOpen()?.layers[level].values[TOOL_VERSION_KEY + kindName])
    .flatMap(text => {
      const value = text === undefined ? undefined : parsed(text);
      return typeof value === 'string' && value !== LATEST && value !== LATEST_PREVIEW && !seen.has(value)
        ? [value]
        : [];
    });
  return [
    [LATEST, `Latest (${chosenVersion(LATEST, there, tool).version.version})`],
    [LATEST_PREVIEW, `Latest preview (${chosenVersion(LATEST_PREVIEW, there, tool).version.version})`],
    ...versions.map((one): [string, string] => [
      one.version,
      `${one.version} · ${one.location || 'comes with Plicea'}`,
    ]),
    ...[...new Set(chosen)].map((version): [string, string] => [version, `${version} · not found`]),
  ];
}
/* the settings the tools have of their own, each on the page it names, or else in the tool's settings panel: under the
   tool's row of Tools, folded until that row is opened */
export const toolSettings = (): Setting[] => [
  ...toolKinds().flatMap(kind => settingsOfTool(kind.name, portalIfSaid()?.views.settingsOf?.(kind.name) ?? [])),
  ...namedTools().flatMap(named => settingsOfTool(named.name, named.settings)),
];
/* the settings of the tool of a kind, or of a tool without a kind by its name, as the dialog shows them */
const settingsOfTool = (kind: string, own: readonly ToolSetting[]): Setting[] =>
  own.map((one): Setting => ({
    key: toolSettingKey(kind, one),
    page: one.page ?? PAGES.tools,
    ...((one.page ?? PAGES.tools) === PAGES.tools ? { under: TOOL_KEY + kind } : {}),
    label: one.label,
    ...(one.about ? { about: one.about } : {}),
    kind: one.kind,
    ...(one.options ? { options: one.options } : {}),
    ...(one.placeholder ? { placeholder: one.placeholder } : {}),
    ...(one.columns ? { columns: one.columns, secretsAs: `${TOOL_SECRET_PREFIX}${kind}.` } : {}),
    ...(one.draws ? { draws: one.draws } : {}),
    ...(one.whileOff ? { whileOff: one.whileOff } : {}),
    ...(one.found ? { found: { tool: kind, key: one.key } } : {}),
    fallback: one.fallback,
    ...(one.shownWhen
      ? {
          shownWhen: {
            key: toolSettingKey(
              kind,
              own.find(other => other.key === present(one.shownWhen, 'one.shownWhen').key),
            ),
            is: one.shownWhen.is,
          },
        }
      : {}),
  }));
/* The secret a secret column of a list of entries keeps for one entry (toolSecrets.<kind>.<column>_<id>), as a setting
   of its own, which the dialog writes and takes away as it does every secret; none where no list has such a column. */
export function entrySecretOf(key: string): Setting | undefined {
  if (!key.startsWith(TOOL_SECRET_PREFIX)) {
    return undefined;
  }
  for (const list of toolSettings()) {
    for (const column of list.columns ?? []) {
      if (
        column.kind === 'secret' &&
        list.secretsAs &&
        new RegExp(`^${escaped(list.secretsAs + column.key)}_[A-Za-z0-9]+$`).test(key)
      ) {
        return { key, page: list.page, label: `${list.label}: ${column.label}`, kind: 'secret', fallback: '' };
      }
    }
  }
  return undefined;
}
const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/* what a tool's own setting is kept as: a secret with the program's secrets, one only a person or the host instance
   sets apart from those a project may set, the others as every tool setting */
const toolSettingKey = (kind: string, one: Pick<ToolSetting, 'key' | 'kind' | 'own'> | undefined): string =>
  `${one?.kind === 'secret' ? TOOL_SECRET_PREFIX : one?.own ? TOOL_OWN_PREFIX : TOOL_SETTING_KEY}${kind}.${one?.key ?? ''}`;
export const parsed = (text: string): string | boolean | undefined => {
  try {
    const value = JSON.parse(text) as unknown;
    return typeof value === 'string' || typeof value === 'boolean' ? value : undefined;
  } catch {
    return undefined;
  }
};

/* the tool of a kind by its folder, from its type (adp/<tool>@<version>) */
export const toolOf = (type: string): string => type.replace(/^adp\//, '').replace(/@.*/, '');
