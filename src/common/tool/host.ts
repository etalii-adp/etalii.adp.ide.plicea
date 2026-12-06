/* The one way a tool reaches the page it is drawn in: host, the ToolHost of contract.ts, which the page provides
   before it draws a tool (provideHost, in src/common/ide/tool-host.ts). This file imports nothing of the page: a tool
   that asks host for something asks the contract, and the page answers it. */
import type { ToolHost } from './contract';

let provided: ToolHost | null = null;

/* what the page provided; asked before that it says so, as no tool is drawn before the page is */
export const host: ToolHost = new Proxy({} as ToolHost, {
  get(_, group: string | symbol) {
    if (!provided) throw new Error('A tool asked the page before the page provided its host');
    return provided[group as keyof ToolHost];
  },
});

/* the page provides its host once, before it draws a tool */
export function provideHost(implementation: ToolHost): void {
  provided = implementation;
}
