/* The one way a tool reaches the page it is drawn in: host, the ToolHost of contract.ts, and the capabilities a tool
   asks for by name besides it, which the page provides before it draws a tool (provideHost, in
   src/client/common/ide/tool-host.ts). This file imports nothing of the page: a tool that asks host for something asks the
   contract, and the page answers it. */
import type { CapabilityName, ToolCapabilities, ToolHost } from './contract';

let provided: ToolHost | null = null;
let capabilities: Partial<ToolCapabilities> = {};

/* what the page provided; asked before that it says so, as no tool is drawn before the page is */
export const host: ToolHost = new Proxy({} as ToolHost, {
  get(_, group: string | symbol) {
    if (!provided) throw new Error('A tool asked the page before the page provided its host');
    return provided[group as keyof ToolHost];
  },
});

/* A capability of the page a tool needs besides the core (contract.ts, ToolCapabilities). It is asked for where a
   tool's module is loaded, before the page provides it, so what is given answers each call as the page provides it
   then; a page that offers no such capability says so at the first call. */
export function capability<N extends CapabilityName>(name: N): ToolCapabilities[N] {
  return new Proxy({} as ToolCapabilities[N], {
    get(_, member: string | symbol) {
      if (!provided) throw new Error('A tool asked the page before the page provided its host');
      const offered = capabilities[name];
      if (!offered) throw new Error(`This page offers no ${name} to its tools`);
      return (offered as unknown as Record<string | symbol, unknown>)[member];
    },
  });
}

/* the page provides its host, and the capabilities it offers, once, before it draws a tool */
export function provideHost(implementation: ToolHost, offered: Partial<ToolCapabilities> = {}): void {
  provided = implementation;
  capabilities = offered;
}
