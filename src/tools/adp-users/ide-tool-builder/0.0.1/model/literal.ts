/* A value as it is written in TypeScript, in the shape Plicea's own files have: single quotes, a name without quotes
   where it can do without, and what fits on a line on one line. */
const NAME = /^[A-Za-z_$][\w$]*$/;
const WIDTH = 116;

export const quoted = (text: string): string =>
  text.includes("'") && !text.includes('"')
    ? JSON.stringify(text)
    : `'${JSON.stringify(text)
        .slice(1, -1)
        .replaceAll('\\"', '"')
        .replaceAll("'", String.raw`\'`)}'`;

/** The text of a value; within is how far the line it starts on is indented, and taken what stands before it there. */
export function literal(value: unknown, within = 0, taken = 0): string {
  if (typeof value === 'string') {
    return quoted(value);
  }
  if (typeof value !== 'object' || value === null) {
    return String(value);
  }
  const list = Array.isArray(value);
  const entries: Array<readonly [key: string, text: unknown]> = list
    ? value.map(one => ['', one] as const)
    : Object.entries(value).flatMap(([key, one]) =>
        one === undefined ? [] : [[`${NAME.test(key) ? key : quoted(key)}: `, one] as const],
      );
  if (!entries.length) {
    return list ? '[]' : '{}';
  }
  const flat = entries.map(([key, one]) => key + literal(one, 0, -Infinity)).join(', ');
  const line = list ? `[${flat}]` : `{ ${flat} }`;
  if (!line.includes('\n') && within + taken + line.length <= WIDTH) {
    return line;
  }
  const indent = ' '.repeat(within + 2);
  const rows = entries.map(([key, one]) => `${indent}${key}${literal(one, within + 2, key.length + 1)},`);
  return `${list ? '[' : '{'}\n${rows.join('\n')}\n${' '.repeat(within)}${list ? ']' : '}'}`;
}
