/* The tests that are in the source files of a crate. */
import type { CargoToml } from '../../read-cargo-toml';
import type { FoundTest, Tested } from './results';
import { crateNameOf } from '../../cargo-toml';
import { targetsOf, moduleOf, binaryOf } from '../../targets';
import { testsInSource } from '../../tests-source';
import { fullNameOf } from '../../results';
import type { Profile } from '../../settings';
import { testedSaid } from '../../../../../ide/ide-debug/0.0.1/public';

/** The tests of a crate as its files say them, by the text of each file from the crate's folder: the crate of the
    service, which reads the folder, and that of a page, which reads the hierarchy. */
export function testsOfCrate(
  read: CargoToml,
  path: string,
  texts: ReadonlyMap<string, string>,
  toItem: (file: string) => string,
): FoundTest[] {
  const name = crateNameOf(read, path);
  const targets = targetsOf(read, [...texts.keys()], path);
  return [...texts].flatMap(([file, text]) => {
    const at = moduleOf(targets, file);
    return at
      ? testsInSource(text).map(one => {
          const test = [...at.modules, one.name].join('::');
          return { ...one, name: test, fullName: fullNameOf(binaryOf(name, at.target), test), file: toItem(file) };
        })
      : [];
  });
}

/* a program to start, as the pages and the agent name it */
export interface GivenProgram {
  readonly program: string;
  readonly crate?: string;
  readonly profile?: Profile;
  readonly arguments?: readonly string[];
}

/* what the agent is told of a run of tests: of one that failed, what it wrote with its panic */
export const saidOf = (tested: Tested, what: string): string =>
  testedSaid(
    {
      ...tested,
      run: { ...tested.run, results: tested.run.results.map(one => ({ ...one, stack: one.output ?? one.place })) },
    },
    what,
  );
