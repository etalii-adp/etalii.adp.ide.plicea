/* Reads a formula back into the OpenMath object it shows. */
import {
  ABS,
  BOTH_SIDES,
  CD,
  DIFFERENTIAL_SIGNS,
  DIVIDE,
  type Form,
  INTEGER_INTERVAL,
  INTERVAL,
  LAMBDA,
  NAME,
  type Notations,
  OM,
  OM_HREF,
  OM_ID,
  OM_TEXT,
  OM_XML,
  OTHER,
  POWER,
  ROOT,
  TIMES,
  emptyPlace,
  isEmptyPlace,
  sameSymbol,
  symbolOfToken,
} from './notation';
import { type Piece, type Reading, keptOm, pairsOf, rowsOfTable, splitOn, splitOnFirst, unsigned } from '../split-on';
import { type Box, type Item, type Row, type Token, box } from '../items-of';
import { type OMS, type Om, oma, omattr, ombind, ome, omf, omi, oms, omstr, omv } from '../openmath/meaning';
import { isLarge, isLimit } from '../formula';
import { bare } from '../openmath/om-paths';
import { nth } from '../../../../../core/platform/present';

/* Reads a row of a formula as an OpenMath object. */
export class Reader {
  private readonly notations: Notations;
  private readonly readings: Reading[];

  constructor(notations: Notations, readings: Reading[]) {
    this.notations = notations;
    this.readings = readings;
  }

  row(row: Row): Om {
    const pieces = this.pieces(row);
    if (!pieces.length) {
      return emptyPlace();
    }
    const state = { pieces, at: 0 };
    const read = this.expression(state, 0);
    /* what is left over after a whole expression: read on, as a product of what follows */
    let om = read;
    while (state.at < state.pieces.length) {
      const before = state.at;
      const more = this.expression(state, 0);
      if (state.at === before) {
        state.at++;
      }
      om = oma(TIMES, om, more);
    }
    return om;
  }

  /* --------------------------------------------------------------------------------------------- pieces */

  private pieces(row: Row): Piece[] {
    const pieces: Piece[] = [];
    for (let at = 0; at < row.length; at++) {
      const item = nth(row, at);
      if (item.kind === 'raw') {
        pieces.push({ kind: 'operand', om: ome(oms('moreerrors', 'unexpected'), omstr(item.name)), item });
        continue;
      }
      if (item.kind === 'box') {
        if (isLarge(item) || isLimit(item)) {
          pieces.push({ kind: 'large', item });
          continue;
        }
        const next = row[at + 1];
        pieces.push({ kind: 'operand', om: this.box(item), item });
        void next;
        continue;
      }
      const piece = this.token(item, row[at + 1]);
      if (piece) {
        pieces.push(piece);
      }
    }
    return pieces;
  }

  private token(item: Token, next: Item | undefined): Piece | undefined {
    const symbol = symbolOfToken(item);
    const kind = item.attributes[OM];
    if (item.tag === 'mspace') {
      return undefined;
    }
    if (kind === 'v') {
      return { kind: 'operand', om: omv(item.text), item };
    }
    if (kind === 'i') {
      return { kind: 'operand', om: omi(item.attributes[OM_TEXT] ?? unsigned(item.text)), item };
    }
    if (kind === 'f') {
      const text = item.attributes[OM_TEXT];
      return {
        kind: 'operand',
        om: text?.startsWith('hex:') ? { kind: 'OMF', hex: text.slice(4) } : omf(unsigned(item.text)),
        item,
      };
    }
    if (kind === 's') {
      return { kind: 'operand', om: omstr(item.text), item };
    }
    if (kind === 'ref') {
      return { kind: 'operand', om: { kind: 'OMR', href: item.attributes[OM_HREF] ?? '' }, item };
    }
    if (symbol) {
      if (this.notations.binds(symbol)) {
        return { kind: 'binder', symbol, item };
      }
      const form = this.notations.form(symbol);
      if (item.tag === 'mo' && form && (form.kind === 'infix' || form.kind === 'prefix' || form.kind === 'postfix')) {
        return { kind: 'operator', sign: item.text, symbol, item };
      }
      if (
        (form?.kind === 'integral' || form?.kind === 'definite-integral' || form?.kind === 'sum') &&
        item.tag === 'mo'
      ) {
        return { kind: 'large', item };
      }
      if (
        item.fn ||
        (next?.kind === 'box' && next.shape === 'fence' && next.open === '(' && form?.kind !== 'constant')
      ) {
        return { kind: 'function', symbol, item };
      }
      return { kind: 'operand', om: symbol, item };
    }
    if (item.tag === 'mn') {
      const text = item.text.replace(/\s/g, '');
      return { kind: 'operand', om: /^\d+$/.test(text) ? omi(text) : omf(text), item };
    }
    if (item.tag === 'mtext') {
      return { kind: 'operand', om: omstr(item.text), item };
    }
    if (item.tag === 'mo') {
      if (item.text === '∫' || item.text === '∑' || item.text === '∏') {
        return { kind: 'large', item };
      }
      return { kind: 'operator', sign: item.text, item };
    }
    /* an identifier typed */
    const word = this.notations.word(item.text);
    if (word) {
      const form = this.notations.form(word.symbol);
      if (word.ambiguous) {
        this.readings.push({ text: item.text, taken: `${word.symbol.cd}.${word.symbol.name}`, other: 'v' });
      }
      if (this.notations.binds(word.symbol)) {
        return { kind: 'binder', symbol: word.symbol, item };
      }
      if (form?.kind === 'constant' || (!item.fn && !(next?.kind === 'box' && next.shape === 'fence'))) {
        return form?.kind === 'function' || item.fn
          ? { kind: 'function', symbol: word.symbol, item }
          : { kind: 'operand', om: word.symbol, item };
      }
      return { kind: 'function', symbol: word.symbol, item };
    }
    if (item.fn) {
      return { kind: 'function', symbol: omv(item.text), item };
    }
    return { kind: 'operand', om: omv(item.text), item };
  }

  /* a box is one operand: what it means as a whole */
  private box(item: Box): Om {
    const id = item.attributes[OM_ID];
    if (id !== undefined) {
      return { ...this.row(nth(item.slots, 0)), id };
    }
    const symbol =
      item.attributes[CD] !== undefined ? oms(item.attributes[CD], item.attributes[NAME] ?? '') : undefined;
    const slot = (index: number): Om => this.row(item.slots[index] ?? []);
    switch (item.shape) {
      case 'group': {
        if (item.attributes[OM] === 'kept') {
          return keptOm(item.attributes[OM_XML] ?? '');
        }
        if (item.attributes[OM] === 'attr') {
          return omattr(pairsOf(item.attributes[OM_XML] ?? ''), slot(0));
        }
        return slot(0);
      }
      case 'frac':
        return oma(symbol ?? DIVIDE, slot(0), slot(1));
      case 'sup':
        return oma(symbol ?? POWER, slot(0), slot(1));
      case 'sub': {
        /* x_i: a variable named with its index, where both are plain */
        const base = nth(item.slots, 0);
        const index = nth(item.slots, 1);
        if (base.length === 1 && base[0]?.kind === 'token' && index.every(one => one.kind === 'token')) {
          return omv(`${base[0].text}_${index.map(one => one.text).join('')}`);
        }
        return oma(oms('linalg1', 'vector_selector'), slot(1), slot(0));
      }
      case 'subsup':
        return oma(POWER, this.box(box('sub', [nth(item.slots, 0), nth(item.slots, 1)])), slot(2));
      case 'sqrt':
        return oma(symbol ?? ROOT, slot(0), omi(2));
      case 'root':
        return oma(symbol ?? ROOT, slot(0), slot(1));
      case 'fence':
        return this.fence(item, symbol);
      case 'table':
        return oma(
          oms('linalg2', 'matrix'),
          ...rowsOfTable(item).map(cells => oma(oms('linalg2', 'matrixrow'), ...cells.map(cell => this.row(cell)))),
        );
      default:
        return slot(0);
    }
  }

  private fence(item: Box, symbol: OMS | undefined): Om {
    const inside = nth(item.slots, 0);
    const form = symbol ? this.notations.form(symbol) : undefined;
    /* a matrix or cases inside brackets */
    if (inside.length === 1 && inside[0]?.kind === 'box' && inside[0].shape === 'table') {
      const table = inside[0];
      const tableSymbol =
        table.attributes[CD] !== undefined ? oms(table.attributes[CD], table.attributes[NAME] ?? '') : undefined;
      const tableForm = tableSymbol ? this.notations.form(tableSymbol) : undefined;
      if (tableForm?.kind === 'piecewise' || item.open === '{') {
        return this.piecewise(table, tableSymbol ?? oms('piece1', 'piecewise'), tableForm);
      }
      const rowSymbol = tableForm?.kind === 'matrix' ? tableForm.row : oms('linalg2', 'matrixrow');
      return oma(
        tableSymbol ?? oms('linalg2', 'matrix'),
        ...rowsOfTable(table).map(cells => oma(rowSymbol, ...cells.map(cell => this.row(cell)))),
      );
    }
    const parts = splitOn(inside, ',');
    if (symbol && form && (form.kind === 'enclosed' || form.kind === 'fence')) {
      return oma(symbol, ...parts.map(one => this.row(one)));
    }
    if (item.open === '|' && item.close === '|') {
      return oma(ABS, this.row(inside));
    }
    if (item.open === '{' && item.close === '}') {
      return oma(oms('set1', 'set'), ...parts.filter(one => one.length).map(one => this.row(one)));
    }
    if (parts.length > 1) {
      if (item.open === '[' && item.close === ']') {
        return oma(oms('list1', 'list'), ...parts.map(one => this.row(one)));
      }
      /* a pair in round brackets that is no argument list: an open interval is not guessed, a list is */
      return oma(oms('list1', 'list'), ...parts.map(one => this.row(one)));
    }
    const word = this.notations.word(`${item.open}${item.close}`);
    if (word && item.open !== '(') {
      return oma(word.symbol, this.row(inside));
    }
    return this.row(inside);
  }

  private piecewise(table: Box, symbol: OMS, form: Form | undefined): Om {
    const piece = form?.kind === 'piecewise' ? form.piece : oms('piece1', 'piece');
    const otherwise = form?.kind === 'piecewise' ? form.otherwise : oms('piece1', 'otherwise');
    const pieces = rowsOfTable(table).map(([value, condition]) => {
      const cond = (condition ?? []).filter(
        one => !(one.kind === 'token' && one.tag === 'mtext' && /^\s*if\s*$/.test(one.text)),
      );
      const isOtherwise =
        cond.length === 1 && cond[0]?.kind === 'token' && cond[0].tag === 'mtext' && cond[0].text.includes('otherwise');
      return isOtherwise ? oma(otherwise, this.row(value ?? [])) : oma(piece, this.row(value ?? []), this.row(cond));
    });
    return oma(symbol, ...pieces);
  }

  /* --------------------------------------------------------------------------------------------- expressions */

  private infixOf(piece: Piece | undefined): { symbol: OMS; form: Extract<Form, { kind: 'infix' }> } | undefined {
    if (piece?.kind !== 'operator') {
      return undefined;
    }
    const symbol = piece.symbol ?? this.notations.operator(piece.sign, 'infix');
    const form = symbol && this.notations.form(symbol);
    if (!symbol || form?.kind !== 'infix') {
      return undefined;
    }
    return { symbol, form };
  }

  private expression(state: { pieces: Piece[]; at: number }, least: number): Om {
    let left = this.prefixed(state);
    for (;;) {
      const piece = state.pieces[state.at];
      if (!piece) {
        return left;
      }
      const postfix =
        piece.kind === 'operator'
          ? piece.symbol && this.notations.form(piece.symbol)?.kind === 'postfix'
            ? piece.symbol
            : this.notations.operator(piece.sign, 'postfix')
          : undefined;
      if (postfix) {
        state.at++;
        left = oma(postfix, left);
        continue;
      }
      const infix = this.infixOf(piece);
      if (infix) {
        if (infix.form.precedence < least) {
          return left;
        }
        state.at++;
        const next = infix.form.assoc === 'right' ? infix.form.precedence : infix.form.precedence + 1;
        const right = this.expression(state, next);
        /* a + b + c is one plus of three, as OpenMath writes an n-ary operator; a = b = c stays two relations */
        if (
          infix.form.assoc !== 'none' &&
          infix.form.assoc !== 'right' &&
          left.kind === 'OMA' &&
          left.head.kind === 'OMS' &&
          sameSymbol(left.head, infix.symbol) &&
          !left.id &&
          !(left as { grouped?: boolean }).grouped
        ) {
          left = oma(infix.symbol, ...left.args, right);
        } else {
          left = oma(infix.symbol, left, right);
        }
        continue;
      }
      if (piece.kind === 'operator') {
        /* a sign that is no operator here: a separator or a sign of no meaning, kept as an empty place */
        if (least > 0) {
          return left;
        }
        state.at++;
        left = oma(TIMES, left, emptyPlace());
        continue;
      }
      /* two operands side by side: a product, binding as tightly as times */
      const times = this.notations.form(TIMES);
      const precedence = times?.kind === 'infix' ? times.precedence : 40;
      if (precedence < least) {
        return left;
      }
      const right = this.expression(state, precedence + 1);
      left =
        left.kind === 'OMA' && left.head.kind === 'OMS' && sameSymbol(left.head, TIMES)
          ? oma(TIMES, ...left.args, right)
          : oma(TIMES, left, right);
    }
  }

  private prefixed(state: { pieces: Piece[]; at: number }): Om {
    const piece = state.pieces[state.at];
    if (!piece) {
      return emptyPlace();
    }
    state.at++;
    switch (piece.kind) {
      case 'operand': {
        let om = piece.om;
        if (
          piece.item?.kind === 'box' &&
          piece.item.shape === 'fence' &&
          piece.item.attributes[CD] === undefined &&
          om.kind === 'OMA'
        ) {
          const inBrackets: Om & { grouped: true } = { ...om, grouped: true };
          om = inBrackets;
        }
        /* an application of what is no symbol: f(x), D(f)(x) */
        for (
          let next = state.pieces[state.at];
          next?.kind === 'operand' && next.item?.kind === 'box' && next.item.attributes[OM] === 'apply';
          next = state.pieces[state.at]
        ) {
          state.at++;
          const inside = nth(next.item.slots, 0);
          om = oma(om, ...(inside.length ? splitOn(inside, ',').map(one => this.row(one)) : []));
        }
        return om;
      }
      case 'operator': {
        const symbol =
          (piece.symbol && this.notations.form(piece.symbol)?.kind === 'prefix' ? piece.symbol : undefined) ??
          this.notations.operator(piece.sign, 'prefix');
        const form = symbol && this.notations.form(symbol);
        if (symbol && form?.kind === 'prefix') {
          return oma(symbol, this.expression(state, form.precedence));
        }
        /* an infix operator with nothing before it: an empty place on its left */
        state.at--;
        return emptyPlace();
      }
      case 'function': {
        const next = state.pieces[state.at];
        if (
          next?.kind === 'operand' &&
          next.item?.kind === 'box' &&
          next.item.shape === 'fence' &&
          next.item.open === '('
        ) {
          state.at++;
          const args = splitOn(nth(next.item.slots, 0), ',').map(one => this.row(one));
          return oma(
            piece.symbol,
            ...(args.length === 1 && isEmptyPlace(nth(args, 0)) && !nth(next.item.slots, 0).length ? [] : args),
          );
        }
        /* sin x: the function of what follows, as tightly as a product */
        return oma(piece.symbol, this.expression(state, 41));
      }
      case 'binder': {
        /* ∀x, y. body */
        const vars: Om[] = [];
        while (state.at < state.pieces.length) {
          const next = nth(state.pieces, state.at);
          if (next.kind === 'operator' && (next.sign === '.' || next.sign === ':')) {
            state.at++;
            break;
          }
          state.at++;
          if (next.kind === 'operand' && next.om.kind === 'OMV') {
            vars.push(next.om);
          } else if (next.kind === 'operand' && next.om.kind === 'OMATTR' && bare(next.om).kind === 'OMV') {
            vars.push(next.om);
          }
        }
        const body = this.expression(state, 0);
        return ombind(piece.symbol, vars.length ? vars : [omv('x')], body);
      }
      case 'large':
        return this.large(piece.item, state);
    }
  }

  /* ∑, ∏ under k = a over b; ∫ with or without its limits, up to d x; lim under x → a */
  private large(item: Box | Token, state: { pieces: Piece[]; at: number }): Om {
    const first = item.kind === 'token' ? item : nth(item.slots, 0)[0];
    const signToken = first?.kind === 'token' ? first : undefined;
    const sign = signToken?.text ?? '';
    const given = signToken && symbolOfToken(signToken);
    if (sign === 'lim') {
      const under = item.kind === 'box' ? nth(item.slots, 1) : [];
      const [before, after] = splitOnFirst(under, ['→', '->']);
      const name = before.length === 1 && before[0]?.kind === 'token' ? before[0].text : 'x';
      const body = this.expression(state, 40);
      return oma(
        given ?? oms('limit1', 'limit'),
        after ? this.row(after) : emptyPlace(),
        BOTH_SIDES,
        ombind(LAMBDA, [omv(name)], body),
      );
    }
    if (sign === '∫') {
      const bodyPieces: Piece[] = [];
      let variable: string | undefined;
      while (state.at < state.pieces.length) {
        const next = nth(state.pieces, state.at);
        const after = state.pieces[state.at + 1];
        if (
          next.kind === 'operand' &&
          next.item?.kind === 'token' &&
          DIFFERENTIAL_SIGNS.has(next.item.text) &&
          after?.kind === 'operand' &&
          after.om.kind === 'OMV'
        ) {
          variable = after.om.name;
          state.at += 2;
          break;
        }
        bodyPieces.push(next);
        state.at++;
      }
      const inner = { pieces: bodyPieces, at: 0 };
      let body = bodyPieces.length ? this.expression(inner, 0) : emptyPlace();
      while (inner.at < bodyPieces.length) {
        const before = inner.at;
        const more = this.expression(inner, 0);
        if (inner.at === before) {
          inner.at++;
        }
        body = oma(TIMES, body, more);
      }
      const lambda = ombind(LAMBDA, [omv(variable ?? 'x')], body);
      if (item.kind === 'box' && item.slots.length === 3) {
        const other = signToken?.attributes[OTHER];
        const range = other ? oms(nth(other.split('.'), 0), nth(other.split('.'), 1)) : INTERVAL;
        return oma(
          oms('calculus1', 'defint'),
          oma(range, this.row(nth(item.slots, 1)), this.row(nth(item.slots, 2))),
          lambda,
        );
      }
      return oma(given?.name === 'int' ? given : oms('calculus1', 'int'), lambda);
    }
    /* a sum or a product */
    const symbol = given ?? (sign === '∏' ? oms('arith1', 'product') : oms('arith1', 'sum'));
    const under = item.kind === 'box' ? nth(item.slots, 1) : [];
    const over = item.kind === 'box' && item.slots.length === 3 ? nth(item.slots, 2) : [];
    const [before, after] = splitOnFirst(under, ['=']);
    const name = before.length === 1 && before[0]?.kind === 'token' ? before[0].text : 'k';
    const body = this.expression(state, 40);
    return oma(
      symbol,
      oma(INTEGER_INTERVAL, after ? this.row(after) : emptyPlace(), this.row(over)),
      ombind(LAMBDA, [omv(name)], body),
    );
  }
}
