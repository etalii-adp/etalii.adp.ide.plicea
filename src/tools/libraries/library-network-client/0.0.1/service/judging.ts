/* What holding an answer to its checks takes of the service: regular expressions and JSON schemas. A person writes both,
   and on a program that others reach one of them must not keep it busy for the rest, so that there an expression that
   repeats what repeats is refused, and a long text is matched by its start. */
import Ajv2020 from 'ajv/dist/2020.js';
import type { ToolOffer } from '../../../../../core/platform/service/tool-service';
import type { Judging } from '../format/rules';
import { nth } from '../../../../../core/platform/present';

const MOST_TEXT = 5000;
/* whether an expression can take long on a text it does not match: where a group repeats that holds a repetition or a
   choice, and where more than two parts of it repeat, each of which can take what the others do */
function isTangled(source: string): boolean {
  const groups: boolean[] = [];
  let repeated = 0;
  let isSet = false;
  let closed = false;
  for (let at = 0; at < source.length; at++) {
    const sign = nth(source, at);
    const holds = closed;
    closed = false;
    if (sign === '\\') {
      at++;
    } else if (isSet) {
      isSet = sign !== ']';
    } else if (sign === '[') {
      isSet = true;
    } else if (sign === '(') {
      groups.push(false);
    } else if (sign === ')') {
      closed = groups.pop() ?? false;
      if (closed && groups.length) {
        groups[groups.length - 1] = true;
      }
    } else if (sign === '|' && groups.length) {
      groups[groups.length - 1] = true;
    } else if ('*+{'.includes(sign)) {
      repeated++;
      if (holds || repeated > 2) {
        return true;
      }
      if (groups.length) {
        groups[groups.length - 1] = true;
      }
    }
  }
  return false;
}

/** How a service holds an answer to expressions and schemas: as they are on a program of a person's own and in their
    browser, and within bounds on one that serves others. */
export function judgingOf(offered: ToolOffer): Judging {
  const own = offered.processes || offered.online;
  const expression = (source: string, flags = ''): RegExp => {
    if (!own && isTangled(source)) {
      throw new Error(
        'This Plicea runs no regular expression that may take long: one that repeats a group with a repetition or a choice in it, or more than two parts',
      );
    }
    return new RegExp(source, flags);
  };
  const matches = (source: string, text: string): boolean => {
    const isMatch = expression(source);
    return isMatch.test(own ? text : text.slice(0, MOST_TEXT));
  };
  return {
    matches,
    misfit: (schema, value) => {
      const engine = Object.assign((source: string, flags: string) => expression(source, flags), {
        code: 'new RegExp',
      });
      const ajv = new Ajv2020({ strict: false, validateFormats: false, code: { regExp: engine } });
      let read: unknown;
      try {
        read = JSON.parse(schema);
      } catch {
        throw new Error('The JSON schema is no JSON');
      }
      const { $schema: _, ...held } = (typeof read === 'object' && read !== null ? read : {}) as Record<
        string,
        unknown
      >;
      const isFit = ajv.compile(typeof read === 'boolean' ? read : held);
      if (isFit(value)) {
        return undefined;
      }
      const [error] = isFit.errors ?? [];
      return `${(error?.instancePath ?? '').replace(/^\//, '').replaceAll('/', '.') || 'it'} ${error?.message ?? 'does not fit'}`;
    },
  };
}
