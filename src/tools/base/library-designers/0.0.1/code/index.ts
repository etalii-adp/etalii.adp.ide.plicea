/* The code designer (etalii.adp spec 110, FR-024): the text of an item, typed in and saved, highlighted in the
   language a tool names. It is the page's text editor, which every item shows its text in; a tool whose items are text
   (a source file, a prompt, a query) shows them in it as its view, and reaches it through the tool contract alone. */
import type { Tool } from '../../../../../core/client/common/tool/kit';
import type { Language } from '../../../../../core/platform/client/language';

/* the code designer, as a tool's view: of a language where one is named, and else of the language the name of the
   item's file ends as; with laid, what shows is the document of an item whose tool shows it in another way as well */
export const code =
  ({ language, laid }: { language?: Language; laid?: boolean } = {}): Tool =>
  (area, item, host) => {
    host.shell.text(area, item, language, laid);
  };
export { highlight } from './highlight';
export { piecesOf, type Piece } from './pieces';
