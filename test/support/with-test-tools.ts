/* The tools of the tests given with Plicea's (test/support/tools/README.md): a shared test that needs a document of
   some tool imports this first, after the sets run.mjs gives every test (test/unit/tools-given.ts), and uses a test
   note or a test folder note, so that it names no tool of Plicea. They are taken from their folders while the test is
   bundled (scripts/tools.mjs, plicea:test-tools), as Plicea's are, and join the user portal's set. */
import { TOOLS, COMMON } from 'plicea:test-tools';
import { GIVEN } from '../../src/core/service/workspace/tools/tools-given';
import { provideTools, merged } from '../../src/core/loader/set';
import { sourcedSet } from '../../src/core/loader/packaged';

const tests = sourcedSet(TOOLS, COMMON, { as: 'user' });
provideTools({ ...GIVEN, user: merged(GIVEN.user, tests.sets.user), readers: { ...GIVEN.readers, ...tests.readers } });
