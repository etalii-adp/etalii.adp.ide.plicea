/* What a tool says of its document for the agent, where that opens in one of the generic designers: the name its
   functions are known by, what the agent is told of its documents, and how its file is read and written. */
import type { TextForm } from '../../../../../core/platform/disk';

export interface AgentOf<D> {
  readonly name: string;
  readonly about: string;
  readonly file: { readonly text: TextForm<D> };
}
