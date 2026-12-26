/* A .proto text (https://protobuf.dev/reference/protobuf/proto3-spec/) read into the description of a file protobuf
   itself has, FileDescriptorProto, from which a message is written and read (methods.ts): its messages, enums and
   services, with the names of their types found in the scopes they stand in. It reads proto3 and proto2. What does not
   change how a message is written, as the options and the comments, is passed over; of what is imported it knows
   protobuf's own files alone (google/protobuf/), since a request holds one text. */
import { create } from '@bufbuild/protobuf';
import {
  DescriptorProtoSchema,
  EnumDescriptorProtoSchema,
  FieldDescriptorProtoSchema,
  FieldDescriptorProto_Label as Label,
  FieldDescriptorProto_Type as Type,
  FileDescriptorProtoSchema,
  OneofDescriptorProtoSchema,
  ServiceDescriptorProtoSchema,
  type DescriptorProto,
  type EnumDescriptorProto,
  type FieldDescriptorProto,
  type FileDescriptorProto,
} from '@bufbuild/protobuf/wkt';

const SCALARS: Readonly<Record<string, Type>> = {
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

interface Token {
  readonly text: string;
  readonly line: number;
  readonly isText: boolean;
}
/* a comment, a text between quotes, a word or a number, or a sign */
const TOKEN = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|[\w.+-]+|\s+|[\s\S]/g;
function tokensOf(source: string): Token[] {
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
const pascal = (name: string): string => {
  const json = jsonNameOf(name);
  return json.charAt(0).toUpperCase() + json.slice(1);
};

class Reader {
  private at = 0;
  private readonly isOld: boolean;
  /* the fields whose type is a name, to be found once every name is known, each with the scope it stands in */
  private readonly named: Array<{ field: FieldDescriptorProto; scope: string; line: number }> = [];
  private readonly methods: Array<{ set: (type: string) => void; name: string; scope: string; line: number }> = [];
  private readonly known = new Map<string, Type>();

  constructor(private readonly tokens: readonly Token[]) {
    this.isOld = !tokens.some((token, at) => token.text === 'syntax' && tokens[at + 2]?.text === 'proto3');
  }

  private fail(words: string): never {
    const line = (this.tokens[this.at] ?? this.tokens.at(-1))?.line ?? 1;
    throw new Error(`The .proto text cannot be read, on line ${line}: ${words}.`);
  }
  private next(): Token {
    const token = this.tokens[this.at];
    if (!token) {
      this.fail('it ends too soon');
    }
    this.at++;
    return token;
  }
  private is(text: string): boolean {
    const token = this.tokens[this.at];
    return !!token && !token.isText && token.text === text;
  }
  private takes(text: string): boolean {
    if (this.is(text)) {
      this.at++;
      return true;
    }
    return false;
  }
  private needs(text: string): void {
    if (!this.takes(text)) {
      this.fail(`"${text}" is expected where "${this.tokens[this.at]?.text ?? 'the end'}" stands`);
    }
  }
  private name(what: string): string {
    const { text, isText } = this.next();
    if (isText || !/^[A-Za-z_.][\w.]*$/.test(text)) {
      this.at--;
      this.fail(`the name of ${what} is expected where "${text}" stands`);
    }
    return text;
  }
  private number(): number {
    const { text } = this.next();
    const value = Number(text.replace(/^(?<sign>[+-]?)0(?<digits>[0-7]+)$/, '$<sign>0o$<digits>'));
    if (!Number.isInteger(value)) {
      this.at--;
      this.fail(`a number is expected where "${text}" stands`);
    }
    return value;
  }
  /* passes over a statement: up to its semicolon, or the end of its block */
  private skip(): void {
    let depth = 0;
    for (;;) {
      const { text, isText } = this.next();
      if (isText) {
        continue;
      }
      if (text === '{') {
        depth++;
      } else if (text === '}') {
        depth--;
        if (!depth) {
          this.takes(';');
          return;
        }
      } else if (text === ';' && !depth) {
        return;
      }
    }
  }

  read(known: ReadonlyMap<string, FileDescriptorProto>): FileDescriptorProto {
    const file = create(FileDescriptorProtoSchema, {
      name: 'request.proto',
      ...(this.isOld ? {} : { syntax: 'proto3' }),
    });
    while (this.tokens[this.at]) {
      const word = this.next();
      switch (word.text) {
        case ';':
          break;
        case 'syntax':
          this.needs('=');
          this.next();
          this.needs(';');
          break;
        case 'package':
          file.package = this.name('the package');
          this.needs(';');
          break;
        case 'import': {
          if (this.is('public') || this.is('weak')) {
            this.at++;
          }
          const path = this.next().text;
          const other = known.get(path);
          if (!other && !path.startsWith('google/api/')) {
            this.fail(
              `it imports ${path}, which is not here: put its messages in this text, or leave the text empty to ask the service`,
            );
          }
          if (other) {
            file.dependency.push(path);
            this.know(other);
          }
          this.needs(';');
          break;
        }
        case 'message':
          file.messageType.push(this.message(file.package));
          break;
        case 'enum':
          file.enumType.push(this.enumeration(file.package));
          break;
        case 'service':
          file.service.push(this.service(file.package));
          break;
        case 'option':
        case 'extend':
        case 'edition':
          if (word.text === 'edition') {
            this.at--;
            this.fail(
              'editions of protobuf are not read yet: write it as proto3, or leave the text empty to ask the service',
            );
          }
          this.skip();
          break;
        default:
          this.at--;
          this.fail(`"${word.text}" is none of message, enum, service, import, package and option`);
      }
    }
    this.resolve();
    return file;
  }

  /* the names of a file that is imported */
  private know(file: FileDescriptorProto): void {
    const add = (scope: string, messages: readonly DescriptorProto[], enums: readonly EnumDescriptorProto[]): void => {
      for (const one of messages) {
        this.known.set(`${scope}.${one.name}`, Type.MESSAGE);
        add(`${scope}.${one.name}`, one.nestedType, one.enumType);
      }
      for (const one of enums) {
        this.known.set(`${scope}.${one.name}`, Type.ENUM);
      }
    };
    add(file.package ? `.${file.package}` : '', file.messageType, file.enumType);
  }
  private inScope(scope: string, name: string): string {
    return `${scope && !scope.startsWith('.') ? '.' : ''}${scope}.${name}`;
  }
  /* the whole name of a type, sought from the scope it is named in outwards, and what it is */
  private find(name: string, scope: string, line: number): { type: Type; full: string } {
    const from = scope.replace(/^\./, '').split('.').filter(Boolean);
    const tried = name.startsWith('.')
      ? [name]
      : Array.from({ length: from.length + 1 }, (_, at) => ['', ...from.slice(0, from.length - at), name].join('.'));
    for (const full of tried) {
      const type = this.known.get(full);
      if (type !== undefined) {
        return { type, full };
      }
    }
    throw new Error(`The .proto text cannot be read, on line ${line}: there is no message or enum called ${name}.`);
  }
  private resolve(): void {
    for (const { field, scope, line } of this.named) {
      const { type, full } = this.find(field.typeName, scope, line);
      field.type = field.type === Type.GROUP ? Type.GROUP : type;
      field.typeName = full;
    }
    for (const { set, name, scope, line } of this.methods) {
      set(this.find(name, scope, line).full);
    }
  }

  private typed(field: FieldDescriptorProto, type: string, scope: string, line: number): void {
    const scalar = Object.hasOwn(SCALARS, type) ? SCALARS[type] : undefined;
    if (scalar === undefined) {
      field.typeName = type;
      this.named.push({ field, scope, line });
    } else {
      field.type = scalar;
    }
  }
  /* what stands between brackets after a field: its name in JSON and whether it is packed count, the rest does not */
  private options(field: FieldDescriptorProto): void {
    if (!this.takes('[')) {
      return;
    }
    let depth = 1;
    while (depth) {
      const { text, isText } = this.next();
      if (!isText && (text === '[' || text === '{')) {
        depth++;
      } else if (!isText && (text === ']' || text === '}')) {
        depth--;
      } else if (text === 'json_name' && this.takes('=')) {
        field.jsonName = this.next().text;
      } else if (text === 'packed' && this.takes('=')) {
        const packed = this.next().text === 'true';
        field.options = { ...(field.options ?? {}), $typeName: 'google.protobuf.FieldOptions', packed } as NonNullable<
          FieldDescriptorProto['options']
        >;
      }
    }
  }
  private field(message: DescriptorProto, scope: string, first: string, oneof?: number): void {
    const { line } = this.tokens[this.at - 1];
    let label = Label.OPTIONAL;
    let type = first;
    let isOptional = false;
    if (['repeated', 'optional', 'required'].includes(first) && !this.is('=')) {
      label = first === 'repeated' ? Label.REPEATED : first === 'required' ? Label.REQUIRED : Label.OPTIONAL;
      isOptional = first === 'optional' && !this.isOld;
      type = this.name('a type');
    }
    const field = create(FieldDescriptorProtoSchema, { label });
    if (type === 'map' && this.takes('<')) {
      const key = this.name('a type');
      this.needs(',');
      const value = this.name('a type');
      this.needs('>');
      field.name = this.name('a field');
      const entry = create(DescriptorProtoSchema, { name: `${pascal(field.name)}Entry`, options: { mapEntry: true } });
      [key, value].forEach((one, at) => {
        const name = at ? 'value' : 'key';
        const part = create(FieldDescriptorProtoSchema, {
          name,
          jsonName: name,
          number: at + 1,
          label: Label.OPTIONAL,
        });
        this.typed(part, one, scope, line);
        entry.field.push(part);
      });
      message.nestedType.push(entry);
      this.known.set(this.inScope(scope, entry.name), Type.MESSAGE);
      field.label = Label.REPEATED;
      this.typed(field, entry.name, scope, line);
    } else if (type === 'group') {
      this.fail('groups are not read: write a message of its own');
    } else {
      field.name = this.name('a field');
      this.typed(field, type, scope, line);
    }
    this.needs('=');
    field.number = this.number();
    field.jsonName = jsonNameOf(field.name);
    this.options(field);
    this.needs(';');
    if (oneof !== undefined) {
      field.oneofIndex = oneof;
    }
    field.proto3Optional = isOptional;
    message.field.push(field);
  }
  private message(around: string): DescriptorProto {
    const message = create(DescriptorProtoSchema, { name: this.name('the message') });
    const scope = this.inScope(around, message.name);
    this.known.set(scope, Type.MESSAGE);
    this.needs('{');
    while (!this.takes('}')) {
      const word = this.next().text;
      if (word === ';') {
        continue;
      }
      if (word === 'message' && !this.isField()) {
        message.nestedType.push(this.message(scope));
      } else if (word === 'enum' && !this.isField()) {
        message.enumType.push(this.enumeration(scope));
      } else if (['option', 'reserved', 'extensions', 'extend'].includes(word) && !this.isField()) {
        this.skip();
      } else if (word === 'oneof' && !this.isField()) {
        const index = message.oneofDecl.push(create(OneofDescriptorProtoSchema, { name: this.name('the oneof') })) - 1;
        this.needs('{');
        while (!this.takes('}')) {
          const inner = this.next().text;
          if (inner === 'option') {
            this.skip();
          } else if (inner !== ';') {
            this.field(message, scope, inner, index);
          }
        }
      } else {
        this.field(message, scope, word);
      }
    }
    /* a field that is optional in proto3 is alone in a oneof of its own, after those that are written */
    for (const field of message.field.filter(one => one.proto3Optional)) {
      field.oneofIndex = message.oneofDecl.push(create(OneofDescriptorProtoSchema, { name: `_${field.name}` })) - 1;
    }
    return message;
  }
  /* whether the word just read is the type of a field, as in "message = 1" it cannot be and in "option name = 1" it is */
  private isField(): boolean {
    const [name, sign, number] = this.tokens.slice(this.at, this.at + 3);
    return sign?.text === '=' && /^\d+$/.test(number?.text ?? '') && !name?.isText && !/[()]/.test(name?.text ?? '')
      ? this.tokens[this.at - 1]?.text !== 'option'
      : false;
  }
  private enumeration(around: string): EnumDescriptorProto {
    const made = create(EnumDescriptorProtoSchema, { name: this.name('the enum') });
    this.known.set(this.inScope(around, made.name), Type.ENUM);
    this.needs('{');
    while (!this.takes('}')) {
      const word = this.next().text;
      if ((word === 'option' || word === 'reserved') && !this.is('=')) {
        this.skip();
      } else if (word !== ';') {
        this.needs('=');
        made.value.push({ $typeName: 'google.protobuf.EnumValueDescriptorProto', name: word, number: this.number() });
        this.options(create(FieldDescriptorProtoSchema));
        this.needs(';');
      }
    }
    return made;
  }
  private service(around: string) {
    const service = create(ServiceDescriptorProtoSchema, { name: this.name('the service') });
    const scope = this.inScope(around, service.name);
    this.needs('{');
    while (!this.takes('}')) {
      const word = this.next();
      if (word.text === ';') {
        continue;
      }
      if (word.text !== 'rpc') {
        this.skip();
        continue;
      }
      const method = {
        $typeName: 'google.protobuf.MethodDescriptorProto' as const,
        name: this.name('the method'),
        inputType: '',
        outputType: '',
        clientStreaming: false,
        serverStreaming: false,
      };
      this.needs('(');
      method.clientStreaming = this.takes('stream');
      const input = this.name('a message');
      this.needs(')');
      this.needs('returns');
      this.needs('(');
      method.serverStreaming = this.takes('stream');
      const output = this.name('a message');
      this.needs(')');
      if (this.is('{')) {
        this.skip();
      } else {
        this.needs(';');
      }
      this.methods.push(
        { set: type => (method.inputType = type), name: input, scope, line: word.line },
        { set: type => (method.outputType = type), name: output, scope, line: word.line },
      );
      service.method.push(method);
    }
    return service;
  }
}

/** Reads a .proto text; known are the files it may import, by their paths. Throws, in words with the line, what keeps it
    from being read. */
export const readProto = (source: string, known: ReadonlyMap<string, FileDescriptorProto>): FileDescriptorProto =>
  new Reader(tokensOf(source)).read(known);
