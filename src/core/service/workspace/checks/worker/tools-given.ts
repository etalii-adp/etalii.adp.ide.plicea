/* What the worker that checks files lends the code of the tools before it loads any of it (src/core/loader/loaded.ts):
   the modules of Plicea a package's service side asks for, as the program and the online version's worker lend them
   (../../tools/tools-packaged.ts). check-worker.ts imports this first. */
import { MODULES } from 'plicea:lent/service';
import { lendModules } from '../../../../loader/loaded';

lendModules(MODULES);
