/* Whether an answer is valid: every check of the request holds, and where a request has none, its protocol calls the
   answer good. Where several messages were received, a check of what they hold is met by any of them, and one of what
   they do not hold by all of them. */
import { perhaps } from '../../../../../core/platform/present';
import { asText, fromBase64, toHex } from './bytes';
import { headerOf, type Body, type Exchanged, type Judged } from './answer';
import type { Comparison, Measure, Rule } from '../document';
import { ALONE, AT, NAMES_OF_COMPARISONS, NAMES_OF_MEASURES } from './protocol';

/** What holding an answer to its checks takes from the program: whether a text matches an expression, and what keeps a
    value from fitting a JSON schema, which only the service has the means for. */
export interface Judging {
  matches: (expression: string, text: string) => boolean;
  misfit: (schema: string, value: unknown) => string | undefined;
}

/* a step of a path: a name after a dot, or a place or a quoted name between brackets */
const STEP = /^(?:\.?([^.[\]'"]+)|\[(\d+)\]|\[(?:'([^']*)'|"([^"]*)")\])/;
/** The value at a path of a JSON value, as data[0].id or $.items["a.b"]; nothing where there is none. */
export function valueAt(value: unknown, path: string): unknown {
  let rest = path.trim().replace(/^\$/, '');
  let now = value;
  while (rest) {
    const step = STEP.exec(rest);
    if (!step) {
      throw new Error(`"${path}" is no path: names with dots between them and places in brackets, as data[0].id.`);
    }
    const key = step[1] ?? step[2] ?? step[3] ?? step[4] ?? '';
    if (typeof now !== 'object' || now === null || !Object.hasOwn(now, key)) {
      return undefined;
    }
    now = (now as Record<string, unknown>)[key];
    rest = rest.slice(step[0].length);
  }
  return now;
}

const jsonOf = (body: Body): unknown => {
  try {
    return JSON.parse(body.text ?? '');
  } catch {
    return undefined;
  }
};
const bytesIn = (body: Body): Uint8Array =>
  body.text === undefined ? fromBase64(body.base64 ?? '') : new TextEncoder().encode(body.text);
/** The text of a body, where it is one. */
export const textIn = (body: Body): string | undefined => body.text ?? asText(fromBase64(body.base64 ?? ''));

const said = (value: unknown): string => (typeof value === 'string' ? value : (perhaps(JSON.stringify(value)) ?? ''));
const short = (text: string): string => (text.length > 120 ? `${text.slice(0, 120)}…` : text);

/* everything of an answer a check looks at; nothing where it is not there */
function measured(of: Measure, at: string, answer: Exchanged): unknown[] {
  switch (of) {
    case 'status':
      return [answer.status];
    case 'header':
      return [headerOf(answer.headers, at) ?? headerOf(answer.trailers, at)];
    case 'time':
      return [answer.took.all];
    case 'size':
      return [answer.received.reduce((sum, body) => sum + body.size, 0)];
    case 'count':
      return [answer.received.length];
    case 'json':
      return answer.received.map(body => valueAt(jsonOf(body), at));
    case 'schema':
      return answer.received.map(jsonOf);
    case 'hex':
      return answer.received.map(body => toHex(bytesIn(body)));
    default:
      return answer.received.map(textIn);
  }
}

/* whether what was found is what a check says, which nothing never is but for what is to be missing */
function holds(rule: Rule, found: unknown, judging: Judging): boolean {
  const value =
    rule.of === 'hex'
      ? (rule.value
          ?.toLowerCase()
          .replace(/[\s:,-]+/g, ' ')
          .trim() ?? '')
      : (rule.value ?? '');
  switch (rule.is) {
    case 'exists':
      return found !== undefined;
    case 'missing':
      return found === undefined;
    case 'differs':
      return !same(found, value);
    case 'lacks':
      return !said(found).includes(value);
    default:
      break;
  }
  if (found === undefined) {
    return false;
  }
  switch (rule.is) {
    case 'equals':
      return same(found, value);
    case 'contains':
      return Array.isArray(found) ? found.some(one => same(one, value)) : said(found).includes(value);
    case 'matches':
      return judging.matches(value, said(found));
    case 'above':
      return found !== '' && Number(found) > Number(value);
    case 'below':
      return found !== '' && Number(found) < Number(value);
    default:
      return judging.misfit(value, found) === undefined;
  }
}
/* a value is what a person wrote as it reads, and as the JSON it is: 5 and 5.0, and {"a": 1} however it is spaced */
function same(found: unknown, value: string): boolean {
  if (said(found) === value) {
    return true;
  }
  if (typeof found === 'string') {
    return false;
  }
  try {
    return JSON.stringify(JSON.parse(value)) === JSON.stringify(found);
  } catch {
    return false;
  }
}

/** A check in words: Status is 200. */
export const ruleSaid = (rule: Rule): string =>
  [
    perhaps(NAMES_OF_MEASURES[rule.of]) ?? rule.of,
    AT[rule.of] ? rule.at : '',
    rule.of === 'schema' ? 'fits' : NAMES_OF_COMPARISONS[rule.is],
    ALONE.has(rule.is) || rule.of === 'schema' ? '' : short(rule.value ?? ''),
  ]
    .filter(Boolean)
    .join(' ');

const NONE: ReadonlySet<Comparison> = new Set(['differs', 'lacks', 'missing']);
/** How each check of a request comes out for an answer. */
export function judged(rules: readonly Rule[], answer: Exchanged, usually: string, judging: Judging): Judged[] {
  if (!rules.length) {
    const status = [answer.status, answer.reason].filter(Boolean).join(' ');
    return [{ ok: answer.good, said: usually, ...(answer.good ? {} : { found: status || 'no answer' }) }];
  }
  return rules.map((rule): Judged => {
    const all = measured(rule.of, rule.at ?? '', answer);
    try {
      const ok = NONE.has(rule.is)
        ? all.every(found => holds(rule, found, judging))
        : all.some(found => holds(rule, found, judging));
      if (ok) {
        return { rule, ok, said: ruleSaid(rule) };
      }
      const last = all.at(-1);
      const misfit = rule.of === 'schema' && last !== undefined ? judging.misfit(rule.value ?? '', last) : undefined;
      return {
        rule,
        ok,
        said: ruleSaid(rule),
        found: misfit ?? (last === undefined ? 'nothing' : short(said(last)) || 'an empty text'),
      };
    } catch (error) {
      return { rule, ok: false, said: ruleSaid(rule), found: error instanceof Error ? error.message : String(error) };
    }
  });
}
