/* What the program offers its tools where it runs, and ide-io's faces for a tool (etalii.adp spec 119): said once by its
   entry point as it starts (src/service/main.ts), and read by the calls a tool's page makes (tool-calls.ts) and by the
   functions a tool without a kind offers the agent (tool-functions.ts). */
import type { ToolCallIo, ToolDeclaring, ToolOffer } from '../../platform/service/tool-service';

/* What the program offers its tools' calls where it runs, said once by its entry point as it starts: a program on a
   person's own computer all of it, one that others reach no commands unless it says so, the online version nothing. A
   program that says nothing, as in a test, is taken to run on a person's own computer. */
let offer: ToolOffer = { ownComputer: true, online: false, processes: true, network: true };
/* ide-io's faces for a tool, as the entry point that offers them hands them (src/service/main.ts) */
let ioOf: ((tool: ToolDeclaring, configured?: readonly string[]) => ToolCallIo) | undefined;
/* Sets what the tools offer to be called, and the files, processes and network each call may use. */
export function offerToolCalls(
  offered: ToolOffer,
  io?: (tool: ToolDeclaring, configured?: readonly string[]) => ToolCallIo,
): void {
  offer = offered;
  ioOf = io;
}
/** What the program offers its tools where it runs, and ide-io's faces for a tool, with the hosts its own settings
    name where it declares configuredHosts (src/core/service/workspace/tool-functions.ts). */
export const toolOffer = (): ToolOffer => offer;
export const toolIo = (tool: ToolDeclaring, configured?: readonly string[]): ToolCallIo =>
  (ioOf ?? noIo)(tool, configured);
/* what a program that offers its tools no files, commands or network hands them: every face refuses */
function noIo(tool: ToolDeclaring): ToolCallIo {
  const refuse = (): never => {
    throw new Error(
      `This Plicea offers ${tool.kind?.called ?? tool.named?.label ?? 'its tools'} no files, commands or network.`,
    );
  };
  return {
    home: '',
    files: { read: refuse, readFrom: refuse, list: refuse, watch: refuse },
    run: refuse,
    start: refuse,
    locate: refuse,
    ask: refuse,
    connect: refuse,
  };
}
