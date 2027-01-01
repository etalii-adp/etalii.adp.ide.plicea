/* The tool sets the worker of the online version runs with (etalii.adp spec 110, FR-020, src/core/loader/set.ts): those of
   the program, the readers of folders included, since the worker runs the program's own service with Node's modules
   replaced by shims. Like the program, it takes the tools of every set from their packages, which the site serves
   beside the pages (etalii.adp spec 116, part I, T044; tools-packaged.ts), with the services of the storage they
   answer, but what the tools do that run on a person's own computer alone (src/core/platform/kind.ts, ToolPlace):
   main.ts imports this first, and serves once toolsGiven is done. */
import { packagedTools, PACKAGES, withSent } from '../../service/workspace/tools/tools-packaged';
import { repeated } from '../../platform/texts/repeated';

const given = new URL(self.location.href).searchParams;
/* done once the sets are given: the modules of the packages, as the site serves them beside the worker's folder, each
   asked for again where it did not load */
export const toolsGiven = packagedTools(
  path => repeated(() => import(/* @vite-ignore */ new URL(`../${PACKAGES}/${path}`, self.location.href).href)),
  'web',
  /* the worker of a guest's page, which names its person (src/core/client/worker/main.ts) */
  { forGuest: given.get('start') === 'nothing' && given.has('person'), checking: { worker: 'checks.js' } },
);

/* Takes in the tools of the host of a collaboration that its guest agreed to run (client/collaborate/tools-sent.ts), in
   the worker of the guest's page alone. */
export const takeSent = async (sent: Parameters<typeof withSent>[1]): Promise<void> => {
  await withSent(await toolsGiven, sent);
};
