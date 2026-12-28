/* Starts the IDE page: says what this page is, and mounts the shell with it. */
import '../given/symbols';
import '../portal/tools-given';
import { givePageTools } from '../portal/page-tools-given';
import { loadTools } from '../portal/tools-loaded';
import { go, pageReady } from '../portal/nav';
import { startStored } from '../portal/dialogs/away';
import { startPage } from '../portal/page';
import { ownTheBrowser } from '../portal/ide/app/browser';
import { says } from '../portal/ide/window/portal';
import { highlight } from '../../../tools/base/library-designers/0.0.1/code/highlight';
import { startShell } from '../portal/ide/window/shell';
import { BASE_TOOLS, PAGE_TOOLS } from '../../loader/client/page-tools';
import { languagesReady, loadKindsOf, onToolArrivedOf, propertiesOf, viewsOf } from '../../loader/client/page-views';
import { PAGE_READS as READS } from '../portal/tools-given';

/* what this page is: every tool window, a canvas for a level, the tools of ADP, and the project the visit remembers */
says({
  panels: ['explorer', 'commit', 'properties', 'toolbox', 'problems', 'agent', 'git', 'debug', 'console'],
  canvas: true,
  views: viewsOf(PAGE_TOOLS),
  properties: propertiesOf(PAGE_TOOLS),
  languages: PAGE_TOOLS.languages,
  languagesReady,
  highlight,
  reads: READS,
  parts: BASE_TOOLS.parts,
  loadTools,
  loadKinds: loadKindsOf(PAGE_TOOLS),
  onToolArrived: onToolArrivedOf(PAGE_TOOLS),
});

async function start(): Promise<void> {
  startPage();
  ownTheBrowser();
  /* the tools of the user portal, as their packages say there are */
  await givePageTools();
  /* without a project to open, the project overview is the place to be */
  if (!(await startShell())) {
    go('projects');
    return;
  }
  pageReady();
}

startStored(start);
