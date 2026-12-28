/* What every new tool with a document of its own starts with, whichever its kind: its form on disk, its statements to the
   pages and the service, its checks, and its documentation. */
import type { Texts } from '../work';

const DISK = `/* The file of an item of @NAME@, in YAML, a line to an entry, so that git merges what two people changed. */
import { yamlForm } from @'../../../../ide/ide-settings/0.0.1/disk/public';
import { emptyDocument, type ToolDocument } from @'../document';

export const form = yamlForm<ToolDocument>({ identified: @IDENTIFIED@, empty: emptyDocument });
`;

const CHECKS = `/* What is wrong in a file of @NAME@: the service checks it whenever the file changes, whoever changed it, and the
   Problems list what it finds. */
import type { FindingChecks } from @'../../../../../../core/platform/service/statement';
import { isToolDocument } from @'../../document';
import { findingsOf } from @'../../format/findings';

export const checks: FindingChecks = ({ document }) => (isToolDocument(document) ? findingsOf(document) : []);
`;

const SERVICE = `/* What @NAME@ says of itself to the service (src/core/platform/service/statement.ts, ToolService). What its page asks its service
   goes in service/calls/calls.ts, as calls. */
import type { ToolService } from @'../../../../../core/platform/service/statement';
import { agent } from @'./agent/agent';
import { checks } from @'./checks/checks';
import { form as collaborate } from @'./collaborate/collaborate';

export const tool = { collaborate, checks, agent } satisfies ToolService;
`;

const READS = `/* What keeps @NAME@ from reading a document: the first thing in it that is not what the tool reads, or nothing. */
export { readsDocument as reads } from @'../format/findings';
`;

const CLIENT = `/* What @NAME@ says of itself to the pages (src/core/client/contract/statement.ts, ToolClient). */
import type { ToolClient } from @'../../../../../core/client/contract/statement';
import { shows, view } from @'./view';

export const tool = { view, shows } satisfies ToolClient;
`;

const VIEW = `/* What the page knows of @NAME@ before it opens: the ways it shows in. Its page (opened.tsx) is loaded the first time an
   item of it is opened. */
import { later } from @'../../../../../core/client/portal/tool/kit';

export const view = later(() => import(@'./opened.tsx'));
/* the ways it shows, in the order of their buttons: the one it opens in is the last */
export const shows = ['text', '@WAY@'] as const;
`;

const README = `# @NAME@

@ABOUT@

## What you can do

@CAN@

## How it is kept

@KEPT@
`;

/** The parts of a tool whose document is data of its own. */
export const COMMON: Texts = {
  'disk/disk.ts': DISK,
  'service/service.ts': SERVICE,
  'service/checks/checks.ts': CHECKS,
};
/** The parts of a tool that shows such a document. */
export const SHOWN: Texts = {
  'client/client.ts': CLIENT,
  'client/view.ts': VIEW,
  'client/reads.ts': READS,
};
/** The service of a tool whose document is text. */
export const OF_TEXT: Texts = { 'service/service.ts': SERVICE };
export const DOCS: Texts = { 'docs/readme.md': README };
