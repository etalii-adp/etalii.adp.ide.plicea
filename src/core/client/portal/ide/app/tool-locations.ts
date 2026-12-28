/* "Tool locations" of Settings > Tools: the folders and the git repositories tools are found in, shown as one list of
   entries (Peter, 2026-12-22) and kept as the two settings they always were (toolLocations.folders and
   toolLocations.repositories, src/core/storage/rules.ts), one place a line, so that what was set before holds as it
   did. The program looks in the folders before the repositories, each in its own order. */
import { locationsIn, TOOL_FOLDERS, TOOL_REPOSITORIES, toolLocationsRefused } from '../../../../storage/rules';
import { entriesIn } from '../../settings/entries';
import type { EntryColumn } from '../../../contract/types';

/* the key of the list, which no level keeps, and the two settings it is kept as */
export const TOOL_LOCATIONS = 'toolLocations';
export const LOCATION_KEYS = [TOOL_FOLDERS, TOOL_REPOSITORIES] as const;
export type LocationKey = (typeof LOCATION_KEYS)[number];

const keyOf = (entry: Readonly<Record<string, string>>): LocationKey =>
  entry.kind === 'repository' ? TOOL_REPOSITORIES : TOOL_FOLDERS;

export const LOCATION_COLUMNS: readonly EntryColumn[] = [
  {
    key: 'kind',
    label: 'Kind',
    kind: 'choice',
    options: [
      ['folder', 'Local folder'],
      ['repository', 'Git repository'],
    ],
    orders: true,
  },
  {
    key: 'place',
    label: 'Location',
    kind: 'text',
    placeholder: entry => (entry.kind === 'repository' ? 'https://github.com/owner/tools' : 'C:\\tools or ~/tools'),
    refused: (value, entry) => toolLocationsRefused(keyOf(entry), value) || undefined,
  },
];

/** What a list of entries sets of each of the two settings: an entry without a place sets nothing yet. */
export function placesOf(list: string): Record<LocationKey, string> {
  const entries = entriesIn(list);
  const of = (key: LocationKey): string =>
    locationsIn(
      entries
        .filter(entry => keyOf(entry) === key)
        .map(entry => entry.place ?? '')
        .join('\n'),
    ).join('\n');
  return { [TOOL_FOLDERS]: of(TOOL_FOLDERS), [TOOL_REPOSITORIES]: of(TOOL_REPOSITORIES) };
}

/** The list the two settings make: the one that is being changed while it still says the same, so that an entry
    without a place and the order on the screen stay, and else the folders and then the repositories. */
export function listOf(held: Record<LocationKey, string>, changing?: string): string {
  if (changing !== undefined) {
    const said = placesOf(changing);
    if (LOCATION_KEYS.every(key => said[key] === locationsIn(held[key]).join('\n'))) {
      return changing;
    }
  }
  return JSON.stringify(
    LOCATION_KEYS.flatMap(key => {
      const kind = key === TOOL_FOLDERS ? 'folder' : 'repository';
      return locationsIn(held[key]).map((place, at) => ({ id: `${kind}${at}`, kind, place }));
    }),
  );
}
