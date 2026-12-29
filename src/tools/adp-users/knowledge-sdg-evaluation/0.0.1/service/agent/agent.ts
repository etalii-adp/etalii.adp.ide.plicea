/* What an SDG evaluation offers the agent a person set (src/core/platform/service/agent.ts): the evaluation in words, and
   the functions that read the document it is about, look targets up, mark passages and propose what they do. Whatever
   the agent says of a target is a proposal a person accepts or refuses. A quote is held to what the document says before
   it is marked. The document is read beside the evaluation and never changed. */
import type { AgentForm } from '../../../../../../core/platform/service/agent';
import { withMeta } from '../../../../../../core/platform/service/agent-kit';
import { form } from '../../disk/disk';
import { newEmptyFile } from '../../disk/starter';
import { isSdgDocument } from '../collaborate/objects';
import { type Doc, describe } from './describe';
import { meta } from './meta';
import { proposers } from './proposing';
import { readers } from './reading';

export const agent: AgentForm<Doc> = {
  name: 'sdg_evaluation',
  about:
    'An SDG evaluation weighs what one document of the project (Markdown, HTML or PDF) does for the 17 Sustainable Development Goals and their 169 targets. Passages of the document are marked, and a verdict says what a passage does for a target: it advances it (for), works against it (against), or only names it (named), in full or in part, with a reason and what is missing. A target the document has nothing to do with is said to have no connection, which is told apart from one nobody weighed yet. A tension says how two targets work on each other. Read the whole document first, and the full words of a target before you propose a verdict on it. Weigh what the document commits to, never how well it sounds: a word that is only mentioned is named, and say what works against a target as plainly as what advances it. Everything you say is a proposal; a person accepts or refuses it, and you never say it is decided. Never add the goals up to one score.',
  read: source => {
    const doc: unknown = source.trim() ? form.text.read(source) : newEmptyFile();
    if (!isSdgDocument(doc)) {
      throw new Error(
        'An SDG evaluation names a document and holds passages, verdicts, targets without a connection, and tensions.',
      );
    }
    return doc;
  },
  write: form.text.write,
  describe,
  functions: withMeta([...readers, ...proposers], meta),
};
