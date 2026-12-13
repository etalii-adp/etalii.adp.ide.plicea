/* The tools of the tests given with Plicea's (test/support/tools/README.md): a shared test that needs a document of
   some tool imports this first, after the sets run.mjs gives every test (test/unit/tools-given.ts), and uses a test
   note or a test folder note, so that it names no tool of Plicea. */
import { provideTools, merged } from '../../src/tools/set';
import { SET as ADP } from '../../src/tools/adp-users/_service/tools-set.generated';
import { SET as ADMIN } from '../../src/tools/adp-admin/_service/tools-set.generated';
import { SET as BASE } from '../../src/tools/base/_service/tools-set.generated';
import { READERS } from '../../src/tools/adp-users/tools-html.generated';
import { SET as TESTS } from './tools/_service/tools-set.generated';
import { READERS as TEST_READERS } from './tools/tools-html.generated';

provideTools({ user: merged(ADP, TESTS), admin: ADMIN, base: BASE, readers: { ...READERS, ...TEST_READERS } });
