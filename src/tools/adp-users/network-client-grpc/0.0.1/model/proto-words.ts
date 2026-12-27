/* The words of a .proto file, and the types that are part of the language. */
import { FieldDescriptorProto_Type as Type } from '@bufbuild/protobuf/wkt';

export const SCALARS: Readonly<Record<string, Type>> = {
  double: Type.DOUBLE,
  float: Type.FLOAT,
  int64: Type.INT64,
  uint64: Type.UINT64,
  int32: Type.INT32,
  fixed64: Type.FIXED64,
  fixed32: Type.FIXED32,
  bool: Type.BOOL,
  string: Type.STRING,
  bytes: Type.BYTES,
  uint32: Type.UINT32,
  sfixed32: Type.SFIXED32,
  sfixed64: Type.SFIXED64,
  sint32: Type.SINT32,
  sint64: Type.SINT64,
};

export interface Token {
  readonly text: string;
  readonly line: number;
  readonly isText: boolean;
}
/* a comment, a text between quotes, a word or a number, or a sign */
const TOKEN = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|[\w.+-]+|\s+|[\s\S]/g;
/* The words of a .proto file. */
export function tokensOf(source: string): Token[] {
  const tokens: Token[] = [];
  let line = 1;
  for (const [text] of source.matchAll(TOKEN)) {
    if (/^(?:"|').+/s.test(text)) {
      tokens.push({ text: text.slice(1, -1).replace(/\\(.)/g, '$1'), line, isText: true });
    } else if (!/^(?:\s|\/\/|\/\*)/.test(text)) {
      tokens.push({ text, line, isText: false });
    }
    line += text.split('\n').length - 1;
  }
  return tokens;
}

/** The name of a field in JSON, as protoc makes it: snake_case becomes snakeCase. */
export const jsonNameOf = (name: string): string =>
  name.replace(/_+(.)?/g, (_, letter: string | undefined) => letter?.toUpperCase() ?? '');
export const pascal = (name: string): string => {
  const json = jsonNameOf(name);
  return json.charAt(0).toUpperCase() + json.slice(1);
};
