/* An OpenMath object written as Popcorn. */
import type { Om } from '../../../../libraries/library-math/0.0.1/public';
import { present } from '../../../../../core/platform/present';

/* ---- writing ---- */

/* how tightly each operator binds: the higher, the tighter */
const P = {
  block: 10,
  assign: 20,
  implies: 30,
  equivalent: 40,
  or: 50,
  and: 60,
  relation: 70,
  interval: 80,
  sum: 90,
  product: 100,
  ratio: 110,
  neg: 120,
  power: 130,
  postfix: 140,
  atom: 150,
} as const;
interface Operator {
  readonly sign: string;
  readonly at: number;
  /* gathers any number of operands, as a + b + c */
  readonly many?: boolean;
  /* the operand on the right binds as tightly as the operator, as a - b - c is (a - b) - c */
  readonly left?: boolean;
  readonly right?: boolean;
}
const INFIX: Record<string, Operator> = {
  'prog1.block': { sign: '; ', at: P.block, many: true },
  'prog1.assignment': { sign: ' := ', at: P.assign, right: true },
  'logic1.implies': { sign: ' ==> ', at: P.implies },
  'logic1.equivalent': { sign: ' <=> ', at: P.equivalent },
  'logic1.or': { sign: ' or ', at: P.or, many: true },
  'logic1.and': { sign: ' and ', at: P.and, many: true },
  'relation1.eq': { sign: ' = ', at: P.relation },
  'relation1.neq': { sign: ' != ', at: P.relation },
  'relation1.lt': { sign: ' < ', at: P.relation },
  'relation1.leq': { sign: ' <= ', at: P.relation },
  'relation1.gt': { sign: ' > ', at: P.relation },
  'relation1.geq': { sign: ' >= ', at: P.relation },
  'interval1.interval': { sign: ' .. ', at: P.interval },
  'arith1.plus': { sign: ' + ', at: P.sum, many: true },
  'arith1.minus': { sign: ' - ', at: P.sum, left: true },
  'arith1.times': { sign: ' * ', at: P.product, many: true },
  'arith1.divide': { sign: ' / ', at: P.product, left: true },
  'nums1.rational': { sign: ' // ', at: P.ratio },
  'complex1.complex_cartesian': { sign: ' | ', at: P.ratio },
  'arith1.power': { sign: '^', at: P.power, right: true },
};

/* The Popcorn of an object, or undefined where it holds what Popcorn cannot write: bytes or another format. */
export function popcornOf(om: Om): string | undefined {
  try {
    return written(om).text;
  } catch {
    return undefined;
  }
}

interface Written {
  readonly text: string;
  readonly at: number;
}
const inBrackets = (w: Written, least: number): string => (w.at < least ? `(${w.text})` : w.text);

function written(om: Om): Written {
  const plain = writtenPlain(om);
  if (!om.id) {
    return plain;
  }
  return { text: `${inBrackets(plain, P.postfix)}:${om.id}`, at: P.postfix };
}
function writtenPlain(om: Om): Written {
  switch (om.kind) {
    case 'OMV':
      return { text: `$${om.name}`, at: P.atom };
    case 'OMS':
      return { text: `${om.cd}.${om.name}`, at: P.atom };
    case 'OMI': {
      const negative = om.text.trim().startsWith('-');
      const digits = om.text.trim().replace(/^-/, '');
      const text = digits.startsWith('x') ? `0x${digits.slice(1)}` : digits;
      return negative ? { text: `-${text}`, at: P.neg } : { text, at: P.atom };
    }
    case 'OMF': {
      const value = om.dec ?? String(floatOfHex(om.hex ?? '0'));
      const negative = value.startsWith('-');
      const digits = value.replace(/^-/, '');
      const text = /[.eE]/.test(digits) ? digits : `${digits}.0`;
      return negative ? { text: `-${text}`, at: P.neg } : { text, at: P.atom };
    }
    case 'OMSTR':
      return { text: JSON.stringify(om.text), at: P.atom };
    case 'OMR':
      return { text: /^#[A-Za-z_]\w*$/.test(om.href) ? om.href : `#${JSON.stringify(om.href)}`, at: P.atom };
    case 'OMB':
    case 'OMFOREIGN':
      throw new Error('Popcorn cannot write this.');
    case 'OME':
      return {
        text: `${om.symbol.cd}.${om.symbol.name}!(${om.args.map(arg => written(arg).text).join(', ')})`,
        at: P.postfix,
      };
    case 'OMATTR': {
      const pairs = om.pairs.map(pair => `${pair.key.cd}.${pair.key.name} -> ${written(pair.value).text}`).join(', ');
      return { text: `${inBrackets(written(om.object), P.postfix)}{${pairs}}`, at: P.postfix };
    }
    case 'OMBIND': {
      const vars = om.vars.map(variable => written(variable).text).join(', ');
      return {
        text: `${inBrackets(written(om.binder), P.postfix)}[${vars} -> ${written(om.body).text}]`,
        at: P.postfix,
      };
    }
    case 'OMA':
      return writtenApplication(om.head, om.args);
  }
}

function writtenApplication(head: Om, args: readonly Om[]): Written {
  const key = head.kind === 'OMS' && !head.id ? `${head.cd}.${head.name}` : '';
  if (key === 'list1.list') {
    return { text: `[${args.map(arg => written(arg).text).join(', ')}]`, at: P.atom };
  }
  if (key === 'set1.set') {
    return { text: `{${args.map(arg => written(arg).text).join(', ')}}`, at: P.atom };
  }
  if (key === 'arith1.unary_minus' && args.length === 1) {
    const operand = written(present(args[0], 'args[0]'));
    /* a number right after a minus would read as one negative number */
    const number = present(args[0], 'args[0]').kind === 'OMI' || present(args[0], 'args[0]').kind === 'OMF';
    return { text: `-${number || operand.at < P.neg ? `(${operand.text})` : operand.text}`, at: P.neg };
  }
  const operator = INFIX[key];
  if (operator && (operator.many ? args.length >= 2 : args.length === 2)) {
    const parts = args.map((arg, n) => {
      const w = written(arg);
      /* an operand of the same strength is bracketed where reading would gather it otherwise */
      if (operator.many) {
        return inBrackets(w, operator.at + 1);
      }
      if (operator.right) {
        return inBrackets(w, n === 0 ? operator.at + 1 : operator.at === P.power ? P.neg : operator.at);
      }
      if (operator.left) {
        return inBrackets(w, n === 0 ? operator.at : operator.at + 1);
      }
      return inBrackets(w, operator.at + 1);
    });
    return { text: parts.join(operator.sign), at: operator.at };
  }
  return {
    text: `${inBrackets(written(head), P.postfix)}(${args.map(arg => written(arg).text).join(', ')})`,
    at: P.postfix,
  };
}

/* the number the hexadecimal of 64 bits writes */
function floatOfHex(hex: string): number {
  const view = new DataView(new ArrayBuffer(8));
  view.setBigUint64(0, BigInt(`0x${hex || '0'}`));
  return view.getFloat64(0);
}
