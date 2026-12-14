/* What the text of an item's stored form reads as, per tool. A backend writes these and a tool reads them; in this
   concept every one of them is JSON, except the text an editor shows as it is. The shape of what one tool keeps is in
   the document.ts of its folder under src/tools/adp-users, and that of a generic designer (form, flow, check) in its
   folder under src/tools/base/library-designers/ (etalii.adp spec 110, FR-025); the tools' shapes are named together here. */

/* The tools that each keep a shape of their own. In a tool of knowledge management an element can name another item of
   the project, by its id (link): the element then leads to that item. */
export type * from '../../tools/adp-users/tools-documents.generated';
