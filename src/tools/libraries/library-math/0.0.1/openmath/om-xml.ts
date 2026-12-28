/* OpenMath objects as XML: reading a document of them and writing one. */
import { type Span, type XmlElement, type XmlFault, elementsOf, escaped, readXml } from '../xml';
import { OPENMATH, type Om, type OmFault, type OmRead, read } from './meaning';
import { present } from '../../../../../core/platform/present';

/** An object read from its element, with what is wrong with it; what cannot be read becomes an error object of the
    content dictionary moreerrors, so that the rest is still read. */
export function omOf(element: XmlElement, text: string): OmRead {
  const faults: OmFault[] = [];
  const om = read(element, text, faults);
  return { om, faults };
}

export interface OmObjectRead {
  /* the OMOBJ element, and the object in it */
  readonly element: XmlElement;
  readonly om: Om;
}
export interface OmTextRead {
  readonly objects: readonly OmObjectRead[];
  readonly faults: readonly OmFault[];
  /* where the text is no XML */
  readonly fault?: XmlFault | undefined;
}

/** The OpenMath objects of a text: an OMOBJ, an element holding OMOBJ elements, or a stream of OMOBJ elements one after
    another (as some systems write them), each with where it is written. */
export function readOpenMath(text: string): OmTextRead {
  let document = readXml(text);
  let shift = 0;
  if (document.fault && document.root?.local === 'OMOBJ') {
    /* a stream: read again inside an element of its own, and take the places back */
    const declaration = /^\s*<\?xml[^>]*\?>/.exec(text)?.[0] ?? '';
    const opening = '<stream>';
    const again = readXml(declaration + opening + text.slice(declaration.length) + '</stream>');
    if (!again.fault && again.root) {
      shift = opening.length;
      document = again;
    }
  }
  if (document.fault || !document.root) {
    return { objects: [], faults: [], fault: document.fault };
  }
  const back = (element: XmlElement): XmlElement => (shift ? shifted(element, shift) : element);
  const original = shift ? text : document.text;
  const roots =
    document.root.local === 'OMOBJ' ? [document.root] : elementsOf(document.root).filter(one => one.local === 'OMOBJ');
  const faults: OmFault[] = [];
  const objects = roots.map(root => {
    const element = back(root);
    const readOne = omOf(element, original);
    faults.push(...readOne.faults);
    return { element, om: present(readOne.om, 'readOne.om') };
  });
  if (!roots.length) {
    faults.push({ message: 'The text holds no OpenMath object.', line: 1, column: 1 });
  }
  return { objects, faults };
}

const shiftedSpan = (span: Span, by: number): Span => ({ start: span.start - by, end: span.end - by });
function shifted(element: XmlElement, by: number): XmlElement {
  return {
    ...element,
    span: shiftedSpan(element.span, by),
    tag: shiftedSpan(element.tag, by),
    ...(element.close ? { close: shiftedSpan(element.close, by) } : {}),
    attributes: element.attributes.map(one => ({
      ...one,
      span: shiftedSpan(one.span, by),
      valueSpan: shiftedSpan(one.valueSpan, by),
    })),
    children: element.children.map(child =>
      child.kind === 'text' ? { ...child, span: shiftedSpan(child.span, by) } : shifted(child, by),
    ),
  };
}

/* ------------------------------------------------------------------------------------------------- writing */

export interface Layout {
  /* the indentation of the object's own line, and one step more */
  readonly indent: string;
  readonly step: string;
  readonly eol: string;
}
const ONE_LINE: Layout = { indent: '', step: '', eol: '' };
const DOCUMENT: Layout = { indent: '', step: '  ', eol: '\n' };

const idOf = (om: Om): string => (om.id !== undefined ? ` id="${escaped(om.id)}"` : '');
const attributes = (pairs: ReadonlyArray<readonly [string, string | undefined]>): string =>
  pairs.flatMap(([name, value]) => (value === undefined ? [] : [` ${name}="${escaped(value)}"`])).join('');

/** An object written as the XML encoding: leaves on one line, compound objects one child to a line, indented as the
    layout says; without a layout, all on one line. */
export function omXml(om: Om, layout: Layout = ONE_LINE): string {
  const { indent, step, eol } = layout;
  const deeper: Layout = { indent: indent + step, step, eol };
  const block = (tag: string, open: string, parts: readonly string[]): string =>
    `<${tag}${open}>` + parts.map(part => eol + indent + step + part).join('') + eol + indent + `</${tag}>`;
  switch (om.kind) {
    case 'OMS':
      return `<OMS${attributes([
        ['cdbase', om.cdbase],
        ['cd', om.cd],
        ['name', om.name],
      ])}${idOf(om)}/>`;
    case 'OMV':
      return `<OMV name="${escaped(om.name)}"${idOf(om)}/>`;
    case 'OMI':
      return `<OMI${idOf(om)}>${escaped(om.text)}</OMI>`;
    case 'OMF':
      return `<OMF${attributes([
        ['dec', om.dec],
        ['hex', om.hex],
      ])}${idOf(om)}/>`;
    case 'OMSTR':
      return `<OMSTR${idOf(om)}>${escaped(om.text)}</OMSTR>`;
    case 'OMB':
      return `<OMB${idOf(om)}>${om.text}</OMB>`;
    case 'OMR':
      return `<OMR href="${escaped(om.href)}"${idOf(om)}/>`;
    case 'OMFOREIGN':
      return `<OMFOREIGN${attributes([['encoding', om.encoding]])}${idOf(om)}>${om.xml}</OMFOREIGN>`;
    case 'OMA':
      return block(
        'OMA',
        idOf(om),
        [om.head, ...om.args].map(child => omXml(child, deeper)),
      );
    case 'OME':
      return block(
        'OME',
        idOf(om),
        [om.symbol, ...om.args].map(child => omXml(child, deeper)),
      );
    case 'OMBIND': {
      const varLayout = { ...deeper, indent: deeper.indent + step };
      const vars =
        `<OMBVAR>` +
        om.vars.map(one => eol + varLayout.indent + omXml(one, varLayout)).join('') +
        eol +
        deeper.indent +
        `</OMBVAR>`;
      return block('OMBIND', idOf(om), [omXml(om.binder, deeper), vars, omXml(om.body, deeper)]);
    }
    case 'OMATTR': {
      const pairLayout = { ...deeper, indent: deeper.indent + step };
      const pairs = om.pairs.flatMap(pair => [omXml(pair.key, pairLayout), omXml(pair.value, pairLayout)]);
      const atp =
        `<OMATP>` + pairs.map(part => eol + pairLayout.indent + part).join('') + eol + deeper.indent + `</OMATP>`;
      return block('OMATTR', idOf(om), [atp, omXml(om.object, deeper)]);
    }
  }
}

/** An object as a whole OpenMath XML document of its own. */
export const omDocument = (om: Om, layout = DOCUMENT): string =>
  `<?xml version="1.0" encoding="UTF-8"?>${layout.eol}<OMOBJ xmlns="${OPENMATH}" version="2.0">` +
  `${layout.eol}${layout.step}${omXml(om, { ...layout, indent: layout.step })}${layout.eol}</OMOBJ>${layout.eol}`;
