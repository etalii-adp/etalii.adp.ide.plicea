/* A function as an agent is offered it, and what it answers: the shape Plicea's own functions (tools.ts, downloads.ts,
   hierarchy.ts) and those of the tools are offered in, to a model (model.ts) and over MCP (mcp.ts). */
import type { AgentEffect, AgentFile, AgentParameters } from '../../../platform/service/agent';

/** A function as an agent is offered it. */
export interface AgentTool {
  readonly name: string;
  readonly description: string;
  readonly parameters: AgentParameters;
  /* what a person reads it as, and what calling it does (src/core/platform/service/agent.ts, AgentFunctionMeta): MCP's title
     and tool annotations are made of them, and the description an agent is offered says the effect in a sentence */
  readonly title?: string | undefined;
  readonly effect?: AgentEffect | undefined;
  /* the name of the tool whose function it is, as its functions' names begin with it; none for Plicea's own */
  readonly family?: string;
  /* a function of a tool other than the one of the document in focus, which a model may be left to find with tool
     search rather than be shown (model.ts, defersTools); MCP lists every function as it is */
  readonly deferrable?: boolean;
  /* true where it reaches beyond the project, as an Overpass query asks a service on the network: MCP's openWorldHint */
  readonly openWorld?: true;
  /* runs it, and answers in words; a mistake is answered as words too, and marked so */
  readonly run: (args: Readonly<Record<string, unknown>>) => Promise<AgentToolAnswer>;
}
export interface AgentToolAnswer {
  readonly said: string;
  /* the functions it shows the model, by their names (model/show-functions.ts): sent to Anthropic Messages alone */
  readonly shows?: readonly string[];
  /* a file it shows, as it is */
  readonly file?: AgentFile | undefined;
  readonly failed?: boolean;
  /* the items it changed */
  readonly changed?: readonly string[];
  /* what it did, in a few words, as the answer's steps list it */
  readonly step?: string | undefined;
}
