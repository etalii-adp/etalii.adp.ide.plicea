/* Put in front of a test file by `node test/unit/run.mjs --browser-git` (etalii.adp spec 105, T015): every question of
   git the program asks in that file is answered by the browser's git on the disk, as the online version's worker answers it in
   a browser, so that the program's own tests of git say what of it works there. */
import * as fs from 'node:fs';
/* what git's adapters are handed, as the program hands it before git is asked anything */
import '../../src/core/service/workspace/git-host';
import { browserGit } from '../../src/core/git/browser';
import { useGit } from '../../src/core/git/port';
import { checked } from '../../src/core/git/program/answers';
import { utcOfGit } from './git-utc';

const utc = utcOfGit();

useGit(checked(browserGit({ fs, address: 'https://github.com/etalii-adp/etalii.adp.ide.plicea.git', utc })));
