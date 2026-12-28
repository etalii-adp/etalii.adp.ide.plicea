/* An OpenMath object as the formula that shows it. */
import type { Om } from './openmath/meaning';
import {
  type Drawn,
  NO_PRECEDENCE,
  type Notations,
  OM,
  OM_HREF,
  OM_TEXT,
  OM_XML,
  comma,
  floatOfHex,
  isEmptyPlace,
  kept,
  number,
  symbolAttributes,
  withIdOn,
} from './notation/notation';
import { type Attributes, type Item, type Token, box, token } from './items-of';
import { omXml } from './openmath/om-xml';
import { boundName } from './openmath/om-paths';
import { appliedDrawn } from './notation/applied';

/* An object as the formula that shows it. */
export function drawn(om: Om, notations: Notations): Drawn {
  if (om.id !== undefined) {
    return withIdOn(drawn({ ...om, id: undefined }, notations), om.id);
  }
  switch (om.kind) {
    case 'OMV':
      return { items: [token('mi', om.name, { [OM]: 'v' })], precedence: NO_PRECEDENCE };
    case 'OMI': {
      const value = om.text.replace(
        /^(-?)x([0-9A-Fa-f]+)$/,
        (_, sign: string, hex: string) => sign + BigInt('0x' + hex).toString(),
      );
      const attributes: Attributes = value === om.text ? { [OM]: 'i' } : { [OM]: 'i', [OM_TEXT]: om.text };
      return number(value, attributes);
    }
    case 'OMF': {
      const value = om.dec ?? String(floatOfHex(om.hex ?? '0'));
      const attributes: Attributes = om.dec !== undefined ? { [OM]: 'f' } : { [OM]: 'f', [OM_TEXT]: 'hex:' + om.hex };
      return number(value, attributes);
    }
    case 'OMSTR':
      return { items: [token('mtext', om.text, { [OM]: 's' })], precedence: NO_PRECEDENCE };
    case 'OMR': {
      const name = notations.referenceName?.(om.href) ?? om.href.replace(/^.*#/, '');
      return { items: [token('mi', name, { [OM]: 'ref', [OM_HREF]: om.href })], precedence: NO_PRECEDENCE };
    }
    case 'OMS': {
      const form = notations.form(om);
      if (form?.kind === 'constant') {
        return { items: [token(form.tag ?? 'mi', form.text, symbolAttributes(om))], precedence: NO_PRECEDENCE };
      }
      return {
        items: [
          token('mi', form?.kind === 'function' ? form.text : om.name, {
            ...symbolAttributes(om),
            mathvariant: 'normal',
          }),
        ],
        precedence: NO_PRECEDENCE,
      };
    }
    case 'OMB':
      return kept(om, 'bytes');
    case 'OMFOREIGN':
      return kept(om, om.encoding ? `foreign (${om.encoding})` : 'foreign');
    case 'OME':
      if (isEmptyPlace(om)) {
        return { items: [], precedence: NO_PRECEDENCE };
      }
      return kept(om, `error ${om.symbol.cd}.${om.symbol.name}`);
    case 'OMATTR': {
      const inner = drawn(om.object, notations);
      const pairs = om.pairs.map(pair => omXml(pair.key) + omXml(pair.value)).join('');
      return {
        items: [box('group', [inner.items], { tag: 'mrow', attributes: { [OM]: 'attr', [OM_XML]: pairs } })],
        precedence: inner.precedence,
      };
    }
    case 'OMBIND':
      return boundDrawn(om.binder, om.vars, om.body, notations) ?? kept(om, 'binding');
    case 'OMA':
      return appliedDrawn(om.head, om.args, notations, drawn);
  }
}

function boundDrawn(binder: Om, vars: readonly Om[], body: Om, notations: Notations): Drawn | undefined {
  if (binder.kind !== 'OMS') {
    return undefined;
  }
  const form = notations.form(binder);
  const sign = form?.kind === 'binder' ? form.sign : binder.name;
  const names = vars.map(one => {
    const name = boundName(one);
    return name === undefined
      ? undefined
      : one.kind === 'OMV'
        ? token('mi', name, { [OM]: 'v' })
        : drawn(one, notations).items;
  });
  if (names.some(one => one === undefined)) {
    return undefined;
  }
  const items: Item[] = [token('mo', sign, symbolAttributes(binder))];
  names.forEach((one, at) => {
    if (at) {
      items.push(comma());
    }
    items.push(...(Array.isArray(one) ? one : [one as Token]));
  });
  items.push(token('mo', '.'), ...drawn(body, notations).items);
  /* in a group of its own, so that the commas between its variables are not taken for those of what holds it */
  return { items: [box('group', [items], { tag: 'mrow', attributes: { [OM]: 'bind' } })], precedence: 1 };
}
