/* What git's adapters are handed by the program, and by the worker, which runs the program's own service (etalii.adp
   spec 113, contracts/store-host.md, GitHost): the files the program keeps of its own, the watching of a folder, and
   the hosting services of the online version. An entry point imports this before it asks git anything, so that git reads
   nothing of the program itself. */
import { useGitHost } from '../../git/port';
import { readKept, writeKept } from './system';
import { TIMING, watch } from './files/watch';
import { hosting } from '../example/gen/hosting';

useGitHost({ read: readKept, write: writeKept, watch, timing: TIMING, hosting });
