/* The variables of a document: {{name}} in any text of a request stands for the value of the variable of that name. */
import type { NetDocument, NetRequest, Variable } from '../document';
import { nth } from '../../../../../core/platform/present';

const NAMED = /\{\{([^{}]+)\}\}/g;
/** The names of the variables a value names, in every text in it. */
export function namesIn(value: unknown): string[] {
  if (typeof value === 'string') {
    return [...value.matchAll(NAMED)].map(found => nth(found, 1).trim());
  }
  if (Array.isArray(value)) {
    return value.flatMap(namesIn);
  }
  return typeof value === 'object' && value !== null ? Object.values(value).flatMap(namesIn) : [];
}
export const variableNamed = (doc: NetDocument, name: string): Variable | undefined =>
  (doc.variables ?? []).find(one => one.name === name);

/** A request with the value of every variable it names in its place. Refused where one is not there, or is a secret this
    person did not set. */
export function filled(doc: NetDocument, request: NetRequest, secrets: Readonly<Record<string, string>>): NetRequest {
  /* a value may name other variables, but not the one it is the value of */
  const valueOf = (name: string, within: readonly string[] = []): string => {
    if (within.includes(name)) {
      throw new Error(`The value of {{${name}}} names itself, by way of ${within.join(', ')}.`);
    }
    const variable = variableNamed(doc, name);
    if (!variable) {
      throw new Error(`"${request.name}" names {{${name}}}, and there is no such variable.`);
    }
    if (!variable.secret) {
      return replaced(variable.value ?? '', [...within, name]);
    }
    const value = Object.hasOwn(secrets, variable.id) ? secrets[variable.id] : undefined;
    if (value === undefined) {
      throw new Error(`The secret {{${name}}} is not set in this Plicea. Set it under Variables.`);
    }
    return value;
  };
  const replaced = (text: string, within?: readonly string[]): string =>
    text.replace(NAMED, (_, name: string) => valueOf(name.trim(), within));
  const fill = (value: unknown): unknown =>
    typeof value === 'string'
      ? replaced(value)
      : Array.isArray(value)
        ? value.map(fill)
        : typeof value === 'object' && value !== null
          ? Object.fromEntries(Object.entries(value).map(([key, held]) => [key, fill(held)]))
          : value;
  const { id, name, description, ...rest } = request;
  return { ...(fill(rest) as object), id, name, ...(description ? { description } : {}) };
}

/** A text without the values of the secrets in it. */
export function withoutSecrets(text: string, secrets: Readonly<Record<string, string>>): string {
  return Object.values(secrets)
    .flatMap(value => [value, encodeURIComponent(value), JSON.stringify(value).slice(1, -1)])
    .filter(value => value.length > 3)
    .sort((a, b) => b.length - a.length)
    .reduce((left, value) => left.replaceAll(value, '•••'), text);
}
