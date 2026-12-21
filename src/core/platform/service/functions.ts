/* What a tool without a kind offers the agent a person set (Peter's ask, 2026-12-18, for OSM Overpass): functions that
   work on no document of the project, as a query of a service on the network, declared in the tool's service/
   service.ts (`functions`) beside its tool.ts `named` (src/core/platform/kind.ts, ToolNamed), whose name their names
   begin with. Each is held to its parameters before it runs, as every agent function is (wrongArgs in the service's
   agent/tools.ts), and is handed what it may reach for the person the agent works for (ToolFunctionHost): the tool's
   own settings as the levels say them for that person in that project, its own secrets, and the network, as ide-io
   offers it to the tool. It answers in words, which is all the agent is told: a function never puts a secret in them. */
import type { AgentFunctionMeta, AgentParameters } from './agent';
import type { ToolOffer } from './tool-service';

/** What a function of a tool without a kind is handed beside its arguments. */
export interface ToolFunctionHost {
  /** a setting of the tool's own (toolSettings.<name>.<key>, or toolOwn.<name>.<key> for one only a person or the host
      instance sets), as the levels say it for the person the agent works for; undefined where no level sets it */
  setting: (key: string) => Promise<string | boolean | undefined>;
  /** a secret of the tool's own (toolSecrets.<name>.<key>): the person's own, else the host instance's */
  secret: (key: string) => Promise<string | undefined>;
  /** what the program offers its tools where it runs; the online version offers no network */
  readonly offered: ToolOffer;
  /** asks a host over https, as ide-io allows the tool: those its tool.ts declares, and those its own settings name
      where it declares configuredHosts */
  ask: (address: string, init?: RequestInit) => Promise<Response>;
}

/** What a function answers: its words, and what it did in a few words, as the answer's steps list it. A mistake the
    agent should hear is thrown as an Error, whose words it is answered with. */
export interface ToolFunctionDone {
  readonly said: string;
  readonly step?: string;
}

/** A function a tool without a kind offers the agent. */
export interface ToolFunction {
  /* letters, digits and _; the program puts the tool's name (ToolNamed.name) and _ before it */
  readonly name: string;
  readonly description: string;
  readonly parameters: AgentParameters;
  /* what it tells the agent beside them: every function has it (test/unit/agent-meta.test.ts) */
  readonly meta: AgentFunctionMeta;
  readonly run: (args: Readonly<Record<string, unknown>>, host: ToolFunctionHost) => Promise<ToolFunctionDone>;
}
