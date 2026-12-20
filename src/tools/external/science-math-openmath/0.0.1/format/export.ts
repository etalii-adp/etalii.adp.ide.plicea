/* A formula of an OpenMath sheet in the other forms people take it to (etalii.adp spec 122, FR-046): the JSON encoding
   of OpenMath (OpenMath 2.0, revision 2, and the JSON encoding of the OpenMath Society) and Strict Content MathML, the
   same tree under the names of MathML 3, chapter 4. Popcorn and the XML encoding are written by popcorn.ts and
   library-math's meaning.ts. */
import { escaped, type Om } from '../../../../libraries/library-math/0.0.1/public';

type Json = { readonly [key: string]: unknown };

/** An object in the JSON encoding of OpenMath. */
export function omJson(om: Om): Json {
  const id = om.id ? { id: om.id } : {};
  switch (om.kind) {
    case 'OMS':
      return { kind: 'OMS', ...id, ...(om.cdbase ? { cdbase: om.cdbase } : {}), cd: om.cd, name: om.name };
    case 'OMV':
      return { kind: 'OMV', ...id, name: om.name };
    case 'OMI': {
      const text = om.text.trim();
      const value = /^-?x/.test(text) ? BigInt(text.replace('x', '0x').replace(/^-0x/, '-0x')) : BigInt(text);
      return Number.isSafeInteger(Number(value))
        ? { kind: 'OMI', ...id, integer: Number(value) }
        : { kind: 'OMI', ...id, decimal: value.toString() };
    }
    case 'OMF':
      return om.dec !== undefined
        ? { kind: 'OMF', ...id, decimal: om.dec }
        : { kind: 'OMF', ...id, hexadecimal: om.hex };
    case 'OMSTR':
      return { kind: 'OMSTR', ...id, string: om.text };
    case 'OMB':
      return { kind: 'OMB', ...id, base64: om.text.trim() };
    case 'OMA':
      return { kind: 'OMA', ...id, applicant: omJson(om.head), arguments: om.args.map(omJson) };
    case 'OMBIND':
      return {
        kind: 'OMBIND',
        ...id,
        binder: omJson(om.binder),
        variables: om.vars.map(omJson),
        object: omJson(om.body),
      };
    case 'OMATTR':
      return {
        kind: 'OMATTR',
        ...id,
        attributes: om.pairs.map(pair => [omJson(pair.key), omJson(pair.value)]),
        object: omJson(om.object),
      };
    case 'OME':
      return { kind: 'OME', ...id, error: omJson(om.symbol), arguments: om.args.map(omJson) };
    case 'OMR':
      return { kind: 'OMR', ...id, href: om.href };
    case 'OMFOREIGN':
      return { kind: 'OMFOREIGN', ...id, ...(om.encoding ? { encoding: om.encoding } : {}), foreign: om.xml };
  }
}

/** A whole object in the JSON encoding, as a text. */
export const omJsonText = (om: Om): string =>
  JSON.stringify({ kind: 'OMOBJ', openmath: '2.0', object: omJson(om) }, null, 2);

/** An object as Strict Content MathML, in a math element. */
export function contentMathml(om: Om): string {
  return `<math xmlns="http://www.w3.org/1998/Math/MathML">${content(om)}</math>`;
}
function content(om: Om): string {
  const id = om.id ? ` id="${escaped(om.id)}"` : '';
  switch (om.kind) {
    case 'OMS':
      return `<csymbol${id} cd="${escaped(om.cd)}">${escaped(om.name)}</csymbol>`;
    case 'OMV':
      return `<ci${id}>${escaped(om.name)}</ci>`;
    case 'OMI':
      return om.text.trim().replace(/^-/, '').startsWith('x')
        ? `<cn${id} type="hexdouble">${escaped(om.text.trim())}</cn>`
        : `<cn${id} type="integer">${escaped(om.text.trim())}</cn>`;
    case 'OMF':
      return om.dec !== undefined
        ? `<cn${id} type="double">${escaped(om.dec)}</cn>`
        : `<cn${id} type="hexdouble">${escaped(om.hex ?? '')}</cn>`;
    case 'OMSTR':
      return `<cs${id}>${escaped(om.text)}</cs>`;
    case 'OMB':
      return `<cbytes${id}>${om.text.trim()}</cbytes>`;
    case 'OMA':
      return `<apply${id}>${content(om.head)}${om.args.map(content).join('')}</apply>`;
    case 'OMBIND':
      return `<bind${id}>${content(om.binder)}${om.vars.map(one => `<bvar>${content(one)}</bvar>`).join('')}${content(om.body)}</bind>`;
    case 'OMATTR':
      return `<semantics${id}>${content(om.object)}${om.pairs
        .map(
          pair =>
            `<annotation-xml cd="${escaped(pair.key.cd)}" name="${escaped(pair.key.name)}" encoding="MathML-Content">${content(pair.value)}</annotation-xml>`,
        )
        .join('')}</semantics>`;
    case 'OME':
      return `<cerror${id}>${content(om.symbol)}${om.args.map(content).join('')}</cerror>`;
    case 'OMR':
      return `<share${id} href="${escaped(om.href)}"/>`;
    case 'OMFOREIGN':
      return `<cerror${id}><csymbol cd="moreerrors">unexpected</csymbol><cs>${escaped(om.xml)}</cs></cerror>`;
  }
}
