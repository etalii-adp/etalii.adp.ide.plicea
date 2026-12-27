/* What a page may use of the mathematics library (etalii.adp spec 121, FR-060 to FR-066a): a formula drawn by the
   browser's MathML, the caret and selection measured from it, the canvas of a sheet, a lone formula drawn from
   LaTeX or MathML (for a Markdown cell of a notebook), and a designer of sheets as a whole: all it does but how its
   files are read and written and what is made of a formula's text, which a SheetForm says (sheet/form.ts). */
export * from './formula.tsx';
export * from './caret';
export * from './sheet.tsx';
export * from './lone.tsx';
export type { FormulaProperties, ItemPlace, SheetForm, StepMenu, TextBox } from './sheet/form';
export { CARD_WAY, saidOf } from './sheet/names';
export { changeBy } from './sheet/changing';
export { sheetDesigner } from './sheet/view.tsx';
