/* What the tools made of a knowledge graph read of its file on the service's side: the graph beside a query or a view,
   from the file of the folder they are in. */
import type { AgentFiles } from '../../../../core/platform/service/agent';
import type { KnowledgeGraphDocument } from './document';
import { kind } from './tool';
import { form } from './disk/disk';
import { ignored } from '../../../../core/log';

const text = new TextDecoder();

/** The knowledge graph a query or a view is in, for a function of the agent: refused where it is in none. */
export async function graphBeside(files: AgentFiles): Promise<KnowledgeGraphDocument> {
  for (const name of [...kind.stored, ...kind.also]) {
    const bytes = await files.bytes(name).catch(ignored('data-knowledge-graph/public'));
    if (bytes) {
      return { ...form.empty(), ...(form.text.read(text.decode(bytes)) as Partial<KnowledgeGraphDocument>) };
    }
  }
  throw new Error('It is in no knowledge graph: a query and a view are kept under the knowledge graph they ask.');
}
