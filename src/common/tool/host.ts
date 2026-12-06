/* What a tool may ask of the page it is drawn in: the one way the script of a tool reaches the window that is open,
   its storage, its selection and what draws it again. A tool's folder imports nothing else of src/common/ide; its
   building blocks, which hold no state of the window, are in kit.ts beside this file. A template imports none of
   this: it is handed what it shows and what it can ask for (checks.mjs holds both).

   Each name is here because a tool needs it. A tool that needs more of the page adds it here, to every tool, rather
   than reaching past this file. */

/* the project that is open, its stores, and the one way a tool carries out a command on it */
export { act, project, refused, storage } from '../ide/storage';
/* asking for a part of the page to be drawn again, once what it shows has changed */
export { repaint } from '../ide/repaint';
/* what the window remembers while it is open, and keeping a change to it */
export { keep, state } from '../ide/state';
/* opening an item, selecting one, and showing a part of a tool in the Properties in place of the selection */
export { inspect, openDoc, pick, uninspect } from '../ide/open';
/* the items of the hierarchy as the window has them: by id, by kind and tool, and whether one may be changed */
export {
  byId,
  everyItem,
  lockedWhy,
  modelNamed,
  ofKind,
  ofTool,
  readOnlyBy,
  repositoryOf,
  unwritable,
} from '../ide/model';
/* what the Toolbox offers while the tool shows, and why it is locked */
export { kindEntries, kindOf, lockedBy, toolOffers } from '../ide/toolbox';
/* the commands of the Edit menu that a tool takes while it shows */
export { editEntries, takesEdits, type Edits } from '../ide/edits';
