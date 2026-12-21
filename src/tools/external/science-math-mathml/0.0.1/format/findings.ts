/* What is wrong in a file of MathML, as the Problems list it (etalii.adp spec 121, FR-038 to FR-040): what reading it
   found (format/read.ts), the markup of MathML (an element MathML 4 does not know, an element with the wrong number of
   children, deprecated markup), and the canvas (a name defined twice, a name used that nothing on the sheet defines, a
   label in a justification that names no card, a placeholder left empty, a command that is not known). Each is said on
   the line its card is written on. */
import {
  definitionsOf,
  elementsOf,
  emptySlots,
  labelsOf,
  readXml,
  tokensOf,
  undefinedNames,
  type XmlElement,
} from '../../../../libraries/library-math/0.0.1/public';
import { readMml, type MmlFinding, type MmlRead } from './read';
import { present } from '../../../../../core/platform/present';

/* the elements of MathML 4, presentation and content */
const KNOWN = new Set(
  (
    'math mi mn mo mtext ms mspace mglyph mrow mfrac msqrt mroot mstyle merror mpadded mphantom mfenced menclose msub ' +
    'msup msubsup munder mover munderover mmultiscripts mprescripts none mtable mtr mlabeledtr mtd maligngroup ' +
    'malignmark mstack mlongdiv msgroup msrow mscarries mscarry msline maction semantics annotation annotation-xml ' +
    'apply bind ci cn csymbol cs share cerror cbytes bvar lowlimit uplimit degree logbase domainofapplication ' +
    'condition interval inverse lambda compose ident domain codomain image piecewise piece otherwise set list ' +
    'vector matrix matrixrow momentabout'
  ).split(' '),
);
/* the elements that take a fixed number of children */
const CHILDREN: Readonly<Record<string, number>> = {
  mfrac: 2,
  mroot: 2,
  msub: 2,
  msup: 2,
  msubsup: 3,
  munder: 2,
  mover: 2,
  munderover: 3,
};
const DEPRECATED: Readonly<Record<string, string>> = {
  mfenced:
    'mfenced is deprecated: write its signs as mo in an mrow (the designer does so when the formula is changed).',
};

/* the checks of the markup itself */
function markupOf(read: MmlRead): MmlFinding[] {
  const xml = readXml(read.text);
  if (!xml.root) {
    return [];
  }
  const found: MmlFinding[] = [];
  const visit = (element: XmlElement, inAnnotation: boolean): void => {
    const at = { line: element.line, column: element.column };
    if (!inAnnotation) {
      if (!KNOWN.has(element.local)) {
        found.push({
          severity: 'warning',
          message: `MathML has no element ${element.local}; it is kept but not drawn.`,
          ...at,
        });
      }
      const wanted = CHILDREN[element.local];
      const count = elementsOf(element).length;
      if (wanted !== undefined && count !== wanted) {
        found.push({
          severity: 'error',
          message: `${element.local} has ${count} child elements, where it takes ${wanted}.`,
          ...at,
        });
      }
      const deprecated = DEPRECATED[element.local];
      if (deprecated) {
        found.push({ severity: 'warning', message: deprecated, ...at });
      }
    }
    const inside = inAnnotation || element.local === 'annotation-xml' || element.local === 'annotation';
    for (const child of elementsOf(element)) {
      visit(child, inside);
    }
  };
  visit(xml.root, false);
  return found;
}

/* the checks of the canvas */
function canvasOf(read: MmlRead): MmlFinding[] {
  if (read.form === 'fault' || read.form === 'empty') {
    return [];
  }
  const found: MmlFinding[] = [];
  const placeOf = (card: string): { line: number; column: number } => {
    const span = read.spans.get(card);
    if (!span) {
      return { line: 1, column: 1 };
    }
    const before = read.text.slice(0, span.start);
    return { line: before.split('\n').length, column: span.start - before.lastIndexOf('\n') };
  };
  const sheet = read.sheet;
  for (const [name, places] of definitionsOf(sheet)) {
    if (places.length > 1) {
      for (const place of places.slice(1)) {
        found.push({
          severity: 'warning',
          message: `${name} is defined twice on the sheet.`,
          ...placeOf(place.card),
          element: place.step,
        });
      }
    }
  }
  for (const [name, places] of undefinedNames(sheet)) {
    found.push({
      severity: 'warning',
      message: `Hint: ${name} is used but not defined on the sheet.`,
      ...placeOf(present(places[0], 'places[0]').card),
      element: present(places[0], 'places[0]').step,
    });
  }
  const labels = new Set(labelsOf(sheet).values());
  for (const card of sheet.cards) {
    for (const step of card.steps) {
      if (emptySlots(step.formula).length && step.formula.length) {
        found.push({
          severity: 'warning',
          message: 'A placeholder of this step is left empty.',
          ...placeOf(card.id),
          element: step.id,
        });
      }
      for (const { token } of tokensOf(step.formula)) {
        if (token.tag === 'mi' && token.text.startsWith('\\')) {
          found.push({
            severity: 'warning',
            message: `${token.text} is no command the designer knows; it is kept as text.`,
            ...placeOf(card.id),
            element: step.id,
          });
        }
      }
      for (const label of step.why?.match(/\(\d+\)/g) ?? []) {
        if (!labels.has(label)) {
          found.push({
            severity: 'warning',
            message: `The justification names ${label}, which is the label of no card.`,
            ...placeOf(card.id),
            element: step.id,
          });
        }
      }
    }
  }
  return found;
}

/** Everything wrong in a file of MathML, from its text. */
export function findingsOf(read: MmlRead): MmlFinding[] {
  return [...read.findings, ...(read.form === 'fault' ? [] : markupOf(read)), ...canvasOf(read)];
}
/** The findings of a text, read anew. */
export const findingsOfText = (text: string): MmlFinding[] => findingsOf(readMml(text));
