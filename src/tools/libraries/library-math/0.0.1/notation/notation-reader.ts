/* Reads a formula back into the OpenMath object it shows. */
import {
  BOTH_SIDES,
  CD,
  DIFFERENTIAL_SIGNS,
  INTEGER_INTERVAL,
  INTERVAL,
  LAMBDA,
  OM,
  OTHER,
  TIMES,
  emptyPlace,
  isEmptyPlace,
  sameSymbol,
  symbolOfToken,
} from './notation';
import { type Piece, splitOn, splitOnFirst } from '../split-on';
import type { Box, Token } from '../items-of';
import { type Om, oma, ombind, oms, omv } from '../openmath/meaning';
import { bare } from '../openmath/om-paths';
import { nth } from '../../../../../core/platform/present';
import { RowReader } from './notation-reader/notation-rows';

/* Reads a row of a formula as an OpenMath object. */
export class Reader extends RowReader {
  protected override expression(state: { pieces: Piece[]; at: number }, least: number): Om {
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
