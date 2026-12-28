/* A tool's tests are in the tests/ folder of the tool (ADP-VERIFY-004, docs/tools.md), which goes with the tool: a
   shared test (test/unit/) that reaches into a tool's own files fails once the tool is taken away, and changes with it.
   What a shared test may import of a tool are its public faces, and what says that it is one (tool.ts). */
import { foundAt, importedIn, reachedBy } from './checks-shared.mjs';

const SHARED_TESTS = 'test/unit/';
const OWN_FILE =
  /^src\/tools\/(?:external\/github|[\w-]+)\/[\w-]+\/\d+\.\d+\.\d+\/(?:client|service|disk|format|worker|tests)\/(?!public(?:\.ts)?$)/;
/* the shared tests that import what a tool keeps to itself */
export function testsIn(texts) {
  return Object.entries(texts).flatMap(([file, text]) =>
    file.startsWith(SHARED_TESTS)
      ? importedIn(text)
          .filter(({ named }) => named.startsWith('.') && OWN_FILE.test(reachedBy(file, named)))
          .map(({ index, named }) =>
            foundAt(
              file,
              text,
              index,
              `imports ${named}, a file a tool keeps to itself; a test of a tool is in its tests/ folder, with the helpers of test/support/`,
            ),
          )
      : [],
  );
}
