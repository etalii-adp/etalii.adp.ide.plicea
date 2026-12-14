/* The tool sets the worker of the online version runs with (etalii.adp spec 110, FR-020, src/tools/set.ts): those of
   the program, the readers of folders included, since the worker runs the program's own service with Node's modules
   replaced by shims. Like the program, it takes the tools of the user portal from their packages, which the site serves
   beside the pages (etalii.adp spec 116, part I, T044; tools-packaged.ts): main.ts imports this first, and serves once
   toolsGiven is done. */
import { packagedTools, PACKAGES } from '../../service/workspace/tools-packaged';
import '../../service/workspace/stores-given';

/* done once the sets are given: the modules of the packages, as the site serves them beside the worker's folder */
export const toolsGiven: Promise<unknown> = packagedTools(
  path => import(/* @vite-ignore */ new URL(`../${PACKAGES}/${path}`, self.location.href).href),
);
