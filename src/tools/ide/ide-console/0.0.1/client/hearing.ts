/* Hearing what the services of the tools write to the console (../public.ts), whoever started it: this page, another
   window or the agent. A guest of a collaboration is told nothing of what runs on the host's computer. */
import type { Item, ToolHost } from '../../../../../core/client/portal/tool/kit';
import { CONSOLE, type ConsoleTold } from '../public';
import { told } from './outputs';
import { page } from './reach';
import { ignored } from '../../../../../core/log';

/* the types whose services are heard in the open project, and the items whose outputs were asked for */
let heard = new Map<string, () => void>();
let asked = new Set<string>();
let of: unknown;

/* Hears what the service of a tool, by its type, writes to the console. */
function hear(type: string): boolean {
  const project = page()?.project();
  if (!project) {
    return false;
  }
  if (of !== project) {
    for (const off of heard.values()) {
      off();
    }
    heard = new Map();
    asked = new Set();
    of = project;
  }
  if (!heard.has(type)) {
    heard.set(
      type,
      project.tools.on(type, CONSOLE, body => {
        told(body as ConsoleTold);
      }),
    );
  }
  return true;
}
/** Hears the tools of every kind whose tool writes to the console. */
export function hearAll(): void {
  for (const kind of page()?.kinds.all() ?? []) {
    if (kind.outputs && kind.type) {
      hear(kind.type.split('@', 1)[0] ?? kind.type);
    }
  }
}
/** Hears the tool of an item, and reads once what was written of the item before this page was opened. */
export function hearItem(host: ToolHost, item: Item, type: string): void {
  if (host.service.forGuest || !hear(type) || asked.has(`${type} ${item.id}`)) {
    return;
  }
  asked.add(`${type} ${item.id}`);
  void host.service
    .call<readonly ConsoleTold[]>(item, 'consoleOutputs', {})
    .then(all => {
      for (const one of all) {
        told(one, true);
      }
    })
    /* a page that cannot read them shows what is written from now on */
    .catch(ignored('ide-console/hearing'));
}
