/* An OpenMath object as the formula that shows it. */
import type { Om } from './openmath/meaning';
import {
  BOTH_SIDES,
  type Drawn,
  INTEGER_INTERVAL,
  INTERVAL,
  NO_PRECEDENCE,
  type Notations,
  OM,
  OM_HREF,
  OM_TEXT,
  OM_XML,
  OTHER,
  comma,
  floatOfHex,
  isEmptyPlace,
  kept,
  lambdaOf,
  number,
  part,
  sameSymbol,
  symbolAttributes,
  withIdOn,
} from './notation/notation';
import { type Attributes, type Item, type Token, box, token } from './items-of';
import { omXml } from './openmath/om-xml';
import { boundName } from './openmath/om-paths';
import { nth, present } from '../../../../core/platform/present';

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
      return appliedDrawn(om.head, om.args, notations);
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

function appliedDrawn(head: Om, args: readonly Om[], notations: Notations): Drawn {
  const fallback = (): Drawn => {
    const name = head.kind === 'OMS' ? drawn(head, notations).items : part(drawn(head, notations), NO_PRECEDENCE);
    const inside: Item[] = [];
    args.forEach((arg, at) => {
      if (at) {
        inside.push(comma());
      }
      inside.push(...drawn(arg, notations).items);
    });
    const named = name.length === 1 && name[0]?.kind === 'token' ? [{ ...name[0], fn: true }] : name;
    /* the brackets of an application whose head is no symbol say so, so that they are not read as a product */
    const brackets = head.kind === 'OMS' ? {} : { attributes: { [OM]: 'apply' } };
    return { items: [...named, box('fence', [inside], { open: '(', close: ')', ...brackets })], precedence: 70 };
  };
  if (head.kind !== 'OMS') {
    return fallback();
  }
  const form = notations.form(head);
  if (!form) {
    return fallback();
  }
  const at = symbolAttributes(head);
  switch (form.kind) {
    case 'infix': {
      if (args.length < 2 && form.assoc !== 'none') {
        return fallback();
      }
      if (form.assoc === 'none' && args.length !== 2) {
        return fallback();
      }
      const items: Item[] = [];
      args.forEach((arg, index) => {
        const needs =
          form.assoc === 'right'
            ? index === args.length - 1
              ? form.precedence
              : form.precedence + 1
            : index === 0
              ? form.precedence
              : form.precedence + 1;
        if (index) {
          items.push(token('mo', form.sign, at));
        }
        items.push(...part(drawn(arg, notations), form.assoc === 'none' ? form.precedence + 1 : needs));
      });
      return { items, precedence: form.precedence };
    }
    case 'prefix':
      if (args.length !== 1) {
        return fallback();
      }
      return {
        items: [token('mo', form.sign, at), ...part(drawn(nth(args, 0), notations), form.precedence)],
        precedence: form.precedence,
      };
    case 'postfix':
      if (args.length !== 1) {
        return fallback();
      }
      return {
        items: [...part(drawn(nth(args, 0), notations), form.precedence + 1), token('mo', form.sign, at)],
        precedence: form.precedence,
      };
    case 'function': {
      const inside: Item[] = [];
      args.forEach((arg, index) => {
        if (index) {
          inside.push(comma());
        }
        inside.push(...drawn(arg, notations).items);
      });
      return {
        items: [
          token('mi', form.text, { ...at, mathvariant: 'normal' }, true),
          box('fence', [inside], { open: '(', close: ')' }),
        ],
        precedence: 70,
      };
    }
    case 'fraction':
      if (args.length !== 2) {
        return fallback();
      }
      return {
        items: [
          box(
            'frac',
            args.map(arg => drawn(arg, notations).items),
            { attributes: at },
          ),
        ],
        precedence: NO_PRECEDENCE,
      };
    case 'power':
      if (args.length !== 2) {
        return fallback();
      }
      return {
        items: [
          box('sup', [part(drawn(nth(args, 0), notations), NO_PRECEDENCE), drawn(nth(args, 1), notations).items], {
            attributes: at,
          }),
        ],
        precedence: NO_PRECEDENCE,
      };
    case 'root': {
      if (args.length !== 2) {
        return fallback();
      }
      const degree = nth(args, 1);
      if (degree.kind === 'OMI' && degree.text === '2') {
        return {
          items: [box('sqrt', [drawn(nth(args, 0), notations).items], { attributes: at })],
          precedence: NO_PRECEDENCE,
        };
      }
      return {
        items: [
          box('root', [drawn(nth(args, 0), notations).items, drawn(degree, notations).items], { attributes: at }),
        ],
        precedence: NO_PRECEDENCE,
      };
    }
    case 'fence':
      if (args.length !== 1) {
        return fallback();
      }
      return {
        items: [
          box('fence', [drawn(nth(args, 0), notations).items], { open: form.open, close: form.close, attributes: at }),
        ],
        precedence: NO_PRECEDENCE,
      };
    case 'enclosed': {
      const inside: Item[] = [];
      args.forEach((arg, index) => {
        if (index) {
          inside.push(comma());
        }
        inside.push(...drawn(arg, notations).items);
      });
      return {
        items: [box('fence', [inside], { open: form.open, close: form.close, attributes: at })],
        precedence: NO_PRECEDENCE,
      };
    }
    case 'sum': {
      const [range, fn] = args;
      const lambda = fn && lambdaOf(fn);
      if (
        args.length !== 2 ||
        !lambda ||
        range?.kind !== 'OMA' ||
        range.head.kind !== 'OMS' ||
        !sameSymbol(range.head, INTEGER_INTERVAL) ||
        range.args.length !== 2
      ) {
        return fallback();
      }
      const under: Item[] = [
        token('mi', lambda.name, { [OM]: 'v' }),
        token('mo', '='),
        ...drawn(nth(range.args, 0), notations).items,
      ];
      return {
        items: [
          box('underover', [[token('mo', form.sign, at)], under, drawn(nth(range.args, 1), notations).items]),
          ...part(drawn(lambda.body, notations), 40),
        ],
        precedence: 35,
      };
    }
    case 'integral': {
      const lambda = args.length === 1 ? lambdaOf(nth(args, 0)) : undefined;
      if (!lambda) {
        return fallback();
      }
      return {
        items: [
          token('mo', '∫', at),
          ...part(drawn(lambda.body, notations), 40),
          token('mi', 'd', { mathvariant: 'normal' }),
          token('mi', lambda.name, { [OM]: 'v' }),
        ],
        precedence: 35,
      };
    }
    case 'definite-integral': {
      const [range, fn] = args;
      const lambda = fn && lambdaOf(fn);
      if (
        args.length !== 2 ||
        !lambda ||
        range?.kind !== 'OMA' ||
        range.head.kind !== 'OMS' ||
        range.args.length !== 2
      ) {
        return fallback();
      }
      if (!sameSymbol(range.head, INTERVAL) && range.head.name !== 'interval_cc') {
        return fallback();
      }
      return {
        items: [
          box('subsup', [
            [
              token('mo', '∫', {
                ...at,
                ...(range.head.name !== 'interval' ? { [OTHER]: `${range.head.cd}.${range.head.name}` } : {}),
              }),
            ],
            drawn(nth(range.args, 0), notations).items,
            drawn(nth(range.args, 1), notations).items,
          ]),
          ...part(drawn(lambda.body, notations), 40),
          token('mi', 'd', { mathvariant: 'normal' }),
          token('mi', lambda.name, { [OM]: 'v' }),
        ],
        precedence: 35,
      };
    }
    case 'limit': {
      const [to, side, fn] = args;
      const lambda = fn && lambdaOf(fn);
      if (args.length !== 3 || !lambda || !to || side?.kind !== 'OMS' || !sameSymbol(side, BOTH_SIDES)) {
        return fallback();
      }
      return {
        items: [
          box('under', [
            [token('mi', 'lim', at)],
            [token('mi', lambda.name, { [OM]: 'v' }), token('mo', '→'), ...drawn(to, notations).items],
          ]),
          ...part(drawn(lambda.body, notations), 40),
        ],
        precedence: 35,
      };
    }
    case 'binder':
      return fallback();
    case 'matrix': {
      const rows = args.map(row =>
        row.kind === 'OMA' && row.head.kind === 'OMS' && sameSymbol(row.head, form.row) ? row.args : undefined,
      );
      if (!rows.length || rows.some(row => !row) || new Set(rows.map(row => present(row, 'row').length)).size !== 1) {
        return fallback();
      }
      const columns = present(rows[0], 'rows[0]').length;
      return {
        items: [
          box(
            'fence',
            [
              [
                box(
                  'table',
                  rows.flatMap(row => present(row, 'row').map(cell => drawn(cell, notations).items)),
                  { columns, attributes: at },
                ),
              ],
            ],
            { open: '(', close: ')' },
          ),
        ],
        precedence: NO_PRECEDENCE,
      };
    }
    case 'piecewise': {
      const cells: Item[][] = [];
      for (const piece of args) {
        if (piece.kind !== 'OMA' || piece.head.kind !== 'OMS') {
          return fallback();
        }
        if (sameSymbol(piece.head, form.piece) && piece.args.length === 2) {
          cells.push(drawn(nth(piece.args, 0), notations).items, [
            token('mtext', 'if '),
            ...drawn(nth(piece.args, 1), notations).items,
          ]);
        } else if (sameSymbol(piece.head, form.otherwise) && piece.args.length === 1) {
          cells.push(drawn(nth(piece.args, 0), notations).items, [token('mtext', 'otherwise')]);
        } else {
          return fallback();
        }
      }
      return {
        items: [
          box('fence', [[box('table', cells, { columns: 2, attributes: { ...at, columnalign: 'left left' } })]], {
            open: '{',
            close: '',
          }),
        ],
        precedence: NO_PRECEDENCE,
      };
    }
    case 'constant':
      return fallback();
  }
}
