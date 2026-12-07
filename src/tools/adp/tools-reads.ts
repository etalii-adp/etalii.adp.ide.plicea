/* What keeps a tool from reading a document, by its kind: each from the folder of its tool. A kind whose tool reads
   real files that are JSON and is not the text editor is named here; the document of any other kind is not looked at.
   A document that is an .adp of its own is read by the form on disk (src/backend/disk/document.ts), which says what
   is wrong with its file; a kind whose tool does not read everything that form reads is named here too, and is handed
   the document the form read. */
import { reads as causalloop } from './knowledge-causal-loop/tools-reads';
import { reads as geomap } from './analysis-map/tools-reads';
import { reads as geodata } from './data-geojson/tools-reads';
import { reads as mindmap } from './knowledge-mind-map/tools-reads';
import { reads as scribbles } from './knowledge-scribbles/tools-reads';

/* the first member that is not what the tool reads, by its path and in words, or undefined where it reads the
   document */
export const READS: Record<string, (document: unknown) => string | undefined> = {
  causalloop,
  geodata,
  geomap,
  mindmap,
  scribbles,
};
