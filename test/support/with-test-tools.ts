/* The tools of the tests given with Plicea's (test/support/tools/README.md): a shared test that needs a document of
   some tool imports this first, after the sets run.mjs gives every test (test/unit/tools-given.ts), and uses a test
   note or a test folder note, so that it names no tool of Plicea. */
import { provideTools, merged } from '../../src/tools/set';
import { SET as ADP } from '../../src/tools/adp-users/service/tools-set';
import { SET as ADMIN } from '../../src/tools/adp-admin/service/tools-set';
import { SET as BASE } from '../../src/tools/base/service/tools-set';
import { READERS } from '../../src/tools/adp-users/tools-html';
import { SET as TESTS } from './tools/service/tools-set';
import { READERS as TEST_READERS } from './tools/tools-html';

provideTools({ user: merged(ADP, TESTS), admin: ADMIN, base: BASE, readers: { ...READERS, ...TEST_READERS } });
