/* The tool sets the unit tests run with (etalii.adp spec 110, src/core/loader/set.ts): those of the program, the readers of
   folders included. run.mjs injects this into every test, so that it is given before any module of the shared code is
   loaded, as an entry point gives them. */
import '../../src/core/client/common/symbols-given';
import '../../src/core/service/workspace/tools-given';
import '../../src/core/service/workspace/git-host';
