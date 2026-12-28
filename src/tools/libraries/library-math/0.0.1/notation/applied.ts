/* The formula of an application of a symbol to its arguments, by the notation of the symbol. */

import type { Om } from '../openmath/meaning';
import {
  type Notations,
  type Drawn,
  part,
  NO_PRECEDENCE,
  comma,
  OM,
  symbolAttributes,
  lambdaOf,
  sameSymbol,
  INTEGER_INTERVAL,
  INTERVAL,
  OTHER,
  BOTH_SIDES,
} from './notation';
import { type Item, box, token } from '../items-of';
import { nth, present } from '../../../../../core/platform/present';
/** An application of a symbol, drawn; drawn is how every object in it is. */
export function appliedDrawn(
  head: Om,
  args: readonly Om[],
  notations: Notations,
  drawn: (om: Om, notations: Notations) => Drawn,
): Drawn {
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
