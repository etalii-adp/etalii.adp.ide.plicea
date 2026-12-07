/* Put in front of a test file by `node test/unit/run.mjs --browser-git` (etalii.adp spec 105, T015): every row of git
   the program starts in that file is answered by the browser runner on the disk, as the showcase's worker answers it in
   a browser, so that the program's own tests of git say what of it works there. */
import * as fs from 'node:fs';
import { browserRunner } from '../../src/client/clone-worker/runner';
import { useGitRunner } from '../../src/service/workspace/git/run';
import { utcOfGit } from './git-utc';

const utc = utcOfGit();

useGitRunner(browserRunner({ fs, address: 'https://github.com/etalii-adp/etalii.adp.ide.plicea.git', utc }));
