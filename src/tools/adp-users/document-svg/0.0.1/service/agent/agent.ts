/* What an SVG drawing offers the agent a person set (src/core/platform/service/agent.ts): its elements in words, each
   with its key, its name, where it is and what it looks like, and the functions that change it as the Toolbox, the
   Properties and the context menu of the designer do, through the same operations (format/edit.ts). Every parameter is of
   its own type; markup is a text of SVG, which is what the drawing is made of, and what runs is refused in it. Each
   change answers what it made, by its keys, and what is wrong afterwards. Nothing here reads a disk. */
import type { AgentForm } from '../../../../../../core/platform/service/agent';
import { type Doc, describe } from './describe';
import { withMeta } from '../../../../../../core/platform/service/agent-kit';
import { functions } from './functions';
import { readSvg } from '../../format/read';
import { meta } from './meta';

export const agent: AgentForm<Doc> = {
  name: 'svg',
  about:
    'An SVG drawing is a file of Scalable Vector Graphics: shapes, paths, texts, pictures and groups on a page, x growing to the right and y down. Read it with read_drawing first; it names each element by its key, its id or its place (@2.0), which changes when elements are added, removed or ordered, so read it again after that. Draw a whole picture with add_markup in one go, and use the other functions to change what is there: they keep everything else of the file as it was written. The file is a plain SVG that other programs read, so give what matters a name.',
  read: source => source,
  write: doc => doc,
  unread: doc => readSvg(doc).fault?.message,
  describe: doc => describe(doc),
  functions: withMeta(functions, meta),
};
