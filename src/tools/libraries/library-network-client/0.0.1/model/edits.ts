/* The changes of the document of a network client, as a person makes them on the page and the agent through its
   functions: one way to add a request, set what it sends, and set what makes its answer valid. Each changes the
   document it is given, or throws, in words, why it cannot. */
import { newShortGuid } from '../../../../../core/platform/ids';
import type { Message, NetDocument, NetRequest, Pair, Rule, Variable } from '../document';
import { isOf, formSaid, type Field, type Protocol } from './protocol';
import { ALONE, AT, COMPARISONS, NAMES_OF_COMPARISONS, NAMES_OF_MEASURES } from './protocol';
import { drop } from '../../../../../core/platform/drop';
import { leading } from '../../../../../core/platform/present';

const isNothing = (field: Field, value: unknown): boolean =>
  value === undefined ||
  value === null ||
  value === '' ||
  value === field.usual ||
  (Array.isArray(value) && !value.length);

/** Sets a field of a request; what says nothing, or what holds anyway, is left out of the file. */
export function setField(request: NetRequest, field: Field, value: unknown): void {
  if (isNothing(field, value)) {
    drop(request, field.key);
    return;
  }
  if (!isOf(field, value)) {
    throw new Error(`${field.key} is ${formSaid(field)}.`);
  }
  if (field.form === 'choice' && !field.choices?.some(one => one.value === value)) {
    throw new Error(`${field.key} is one of ${(field.choices ?? []).map(one => one.value).join(', ')}.`);
  }
  request[field.key] =
    field.form === 'pairs'
      ? (value as Pair[]).map(one => ({ name: one.name, value: one.value, ...(one.off ? { off: true } : {}) }))
      : field.form === 'messages'
        ? (value as Message[]).map(one => ({
            value: one.value,
            ...(one.as && one.as !== 'text' ? { as: one.as } : {}),
          }))
        : value;
}
/** Adds a request, after another where one is named, and answers its id. */
export function addRequest(doc: NetDocument, name: string, after?: string): NetRequest {
  const request: NetRequest = { id: newShortGuid(), name };
  const at = doc.requests.findIndex(one => one.id === after);
  doc.requests.splice(at < 0 ? doc.requests.length : at + 1, 0, request);
  return request;
}
/** Puts a copy of a request after it. */
export function copyRequest(doc: NetDocument, id: string): NetRequest | undefined {
  const at = doc.requests.findIndex(one => one.id === id);
  const found = doc.requests[at];
  if (!found) {
    return undefined;
  }
  const copy: NetRequest = {
    ...structuredClone(found),
    id: newShortGuid(),
    name: `${found.name} copy`,
    ...(found.checks ? { checks: found.checks.map(rule => ({ ...rule, id: newShortGuid() })) } : {}),
  };
  doc.requests.splice(at + 1, 0, copy);
  return copy;
}
/** Moves a request to a place in the list, counted from 0. */
export function moveRequest(doc: NetDocument, id: string, to: number): void {
  const at = doc.requests.findIndex(one => one.id === id);
  if (at >= 0) {
    const [request] = leading(doc.requests.splice(at, 1), 1);
    doc.requests.splice(Math.max(0, Math.min(to, doc.requests.length)), 0, request);
  }
}

/** A check made of what was said of it, held to what its protocol can check. */
export function ruleOf(protocol: Protocol, said: Omit<Rule, 'id'>, id = newShortGuid()): Rule {
  if (!protocol.measures.includes(said.of)) {
    throw new Error(`A check looks at one of ${protocol.measures.join(', ')}, not at ${said.of}.`);
  }
  const allowed = COMPARISONS[said.of];
  if (!allowed.includes(said.is)) {
    throw new Error(`${NAMES_OF_MEASURES[said.of]} is held to one of ${allowed.join(', ')}, not to ${said.is}.`);
  }
  if (AT[said.of] && !said.at?.trim()) {
    throw new Error(`A check of a ${NAMES_OF_MEASURES[said.of]} says which in "at".`);
  }
  if (!ALONE.has(said.is) && said.value === undefined) {
    throw new Error(`A check that something ${NAMES_OF_COMPARISONS[said.is]} says what in "value".`);
  }
  return {
    id,
    of: said.of,
    ...(AT[said.of] ? { at: said.at?.trim() } : {}),
    is: said.is,
    ...(ALONE.has(said.is) ? {} : { value: said.value }),
  };
}
/** Sets a variable by its name: its value, or that it is a secret, whose value is never in the file. */
export function setVariable(
  doc: NetDocument,
  name: string,
  value: string | undefined,
  secret: boolean | undefined,
): Variable {
  if (!name.trim() || /[{}]/.test(name)) {
    throw new Error('The name of a variable is a text without braces.');
  }
  const list = doc.variables ?? [];
  const found = list.find(one => one.name === name) ?? { id: newShortGuid(), name };
  if (secret !== undefined) {
    if (secret) {
      found.secret = true;
    } else {
      delete found.secret;
    }
  }
  if (found.secret) {
    delete found.value;
  } else if (value !== undefined) {
    found.value = value;
  }
  doc.variables = list.includes(found) ? list : [...list, found];
  return found;
}
