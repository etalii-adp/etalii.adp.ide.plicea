/* Starts the IDE page: says what this page is, and mounts the shell with it. */
import '../common/symbols-given';
import '../common/tools-given';
import { givePageTools } from '../common/page-tools-given';
import { loadTools } from '../common/tools-loaded';
import { go, pageReady } from '../common/nav';
import { startStored } from '../common/away';
import { startPage } from '../common/page';
import { ownTheBrowser } from '../common/ide/browser';
import { says } from '../common/ide/portal';
import { highlight } from '../../../tools/base/library-designers/code/highlight';
import { startShell } from '../common/ide/shell';
import { LANGUAGES, languagesReady } from '../../../tools/adp-users/_client/tools-languages.generated';
import { linkedOf, propertiesOf } from '../../../tools/adp-users/_client/tools-properties.generated';
import { loadKinds, onToolArrived } from '../../../tools/adp-users/_client/tools-client.generated';
import { PAGE_READS as READS } from '../common/tools-given';
import { PARTS as BASE_PARTS } from '../../../tools/base/_client/tools-parts.generated';
import {
  addedOf,
  keptOf,
  menuOf,
  ownTextOf,
  settingsOf,
  showsOf,
  textFileOf,
  thumbOf,
  viewOf,
} from '../../../tools/adp-users/_client/tools-views.generated';

/* what this page is: every tool window, a canvas for a level, the tools of ADP, and the project the visit remembers */
says({
  panels: ['explorer', 'commit', 'properties', 'toolbox', 'problems', 'agent', 'git'],
  canvas: true,
  views: { viewOf, showsOf, addedOf, keptOf, ownTextOf, textFileOf, thumbOf, settingsOf, menuOf },
  properties: { linkedOf, propertiesOf },
  languages: LANGUAGES,
  languagesReady,
  highlight,
  reads: READS,
  parts: BASE_PARTS,
  loadTools,
  loadKinds,
  onToolArrived,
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
