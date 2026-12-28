/* The work of the SQL language beside the service (src/core/platform/service/tool-work.ts): a text is read by the parser
   of its dialect (dt-sql-parser), which says what is wrong in it, what may stand at a place and which tables a statement
   names. The tables and columns that are offered are those the schema near the query creates (`schema.sql`), those the
   text creates itself, and the columns the text uses of a table. Nothing here reaches a file, the network or a page. */
/* oxlint-disable eslint/no-console -- the console is only kept from what the parser says of a text that is not finished */
import {
  EntityContextType,
  FlinkSQL,
  GenericSQL,
  HiveSQL,
  ImpalaSQL,
  MySQL,
  PostgreSQL,
  SparkSQL,
  TrinoSQL,
  type CommonEntityContext,
  type EntityContext,
  type Suggestions,
} from 'dt-sql-parser';
import { TextDocument } from 'vscode-languageserver-textdocument';
import type { ToolWork } from '../../../../../core/platform/service/tool-work';
import type { QueryAsked, QueryPosition } from '../../../../libraries/library-language-query/0.0.1/public';
import { dialectOf, type Dialect } from '../dialects';
import { FUNCTIONS } from '../functions';

type Parser = MySQL | PostgreSQL | TrinoSQL | SparkSQL | FlinkSQL | HiveSQL | ImpalaSQL | GenericSQL;
const MADE: Readonly<Record<Dialect, () => Parser>> = {
  postgresql: () => new PostgreSQL(),
  mysql: () => new MySQL(),
  trino: () => new TrinoSQL(),
  spark: () => new SparkSQL(),
  flink: () => new FlinkSQL(),
  hive: () => new HiveSQL(),
  impala: () => new ImpalaSQL(),
  standard: () => new GenericSQL(),
};
const parsers = new Map<Dialect, Parser>();
const parserOf = (dialect: Dialect): Parser => {
  const parser = parsers.get(dialect) ?? MADE[dialect]();
  parsers.set(dialect, parser);
  return parser;
};

const DOES = new Set(['check', 'complete', 'describe']);
const MOST_FINDINGS = 200;
const MOST_OFFERED = 100;
/* the kinds of the protocol's completion items */
const KIND = { function: 3, column: 5, schema: 9, table: 7, alias: 6, keyword: 14 } as const;

/* The parser writes what it cannot read in an unfinished text to the console, which is no news while a person types. */
function quietly<R>(run: () => R): R {
  const { error } = console;
  console.error = () => undefined;
  try {
    return run();
  } finally {
    console.error = error;
  }
}

interface Column {
  readonly name: string;
  readonly type?: string;
}
interface Table {
  readonly name: string;
  readonly columns: readonly Column[];
}
const bare = (name: string): string => name.replace(/["`[\]]/g, '');
const lastOf = (name: string): string => name.slice(name.lastIndexOf('.') + 1);
const same = (one: string, other: string): boolean => one.toLowerCase() === other.toLowerCase();
const startsWith = (name: string, typed: string): boolean => name.toLowerCase().startsWith(typed.toLowerCase());

type ColumnOf = NonNullable<CommonEntityContext['columns']>[number];
/* the tables and views a text creates, with their columns */
function createdIn(parser: Parser, text: string): Table[] {
  if (!/\bcreate\b/i.test(text)) {
    return [];
  }
  const found = quietly(() => parser.getAllEntities(text)) ?? [];
  /* a view has the columns of the query it is made of */
  const columnsOf = (one: EntityContext): readonly ColumnOf[] => {
    const own = (one as CommonEntityContext).columns;
    const query = found.find(
      other =>
        other.entityContextType === EntityContextType.QUERY_RESULT &&
        other.belongStmt.rootStmt?.position.startIndex === one.belongStmt.position.startIndex,
    );
    return own ?? (query as CommonEntityContext | undefined)?.columns ?? [];
  };
  return found
    .filter(
      one =>
        one.entityContextType === EntityContextType.TABLE_CREATE ||
        one.entityContextType === EntityContextType.VIEW_CREATE,
    )
    .map(one => ({
      name: bare(one.text),
      columns: columnsOf(one)
        .map(({ text: written, _alias: called, _colType: type }) => ({
          name: lastOf(bare(called?.text ?? written)),
          ...(type ? { type: type.text } : {}),
        }))
        .filter(column => /^[\p{L}\p{N}_$]+$/u.test(column.name)),
    }));
}
/* what the schema creates is read once for each text of it */
let kept: { readonly dialect: Dialect; readonly schema: string; readonly tables: readonly Table[] } | undefined;
function schemaOf(dialect: Dialect, schema: string | undefined): readonly Table[] {
  if (schema === undefined) {
    return [];
  }
  if (kept?.dialect !== dialect || kept.schema !== schema) {
    kept = { dialect, schema, tables: createdIn(parserOf(dialect), schema) };
  }
  return kept.tables;
}

/* a table a statement reads or writes, by the names its columns are written with */
interface Named {
  readonly table: string;
  readonly alias?: string;
}
const TABLES = new Set<EntityContextType>([EntityContextType.TABLE, EntityContextType.VIEW]);
/* the tables of the statement at a place */
function namedAt(parser: Parser, text: string, line: number, column: number): Named[] {
  const found = quietly(() => parser.getAllEntities(text, { lineNumber: line, column })) ?? [];
  const here = found.filter(one => TABLES.has(one.entityContextType));
  const within = here.filter(one => one.belongStmt.isContainCaret);
  return (within.length ? within : here).map(({ text: table, _alias: called }) => ({
    table: bare(table),
    ...(called ? { alias: bare(called.text) } : {}),
  }));
}

/* whether a place is in a comment or in a text between quotes, where nothing is offered */
const ENDS: Readonly<Record<string, string>> = { '--': '\n', '/*': '*/', "'": "'" };
function inWords(before: string): boolean {
  let ends: string | undefined;
  for (const [mark] of before.matchAll(/--|\n|\/\*|\*\/|'/g)) {
    if (ends === undefined) {
      ends = ENDS[mark];
    } else if (ends === mark) {
      ends = undefined;
    }
  }
  return ends !== undefined;
}

/** What of the text around a place matters to it. */
interface Place {
  readonly document: TextDocument;
  readonly offset: number;
  /* the part of the name before the place, and what stands before its dot */
  readonly typed: string;
  readonly qualifier?: string;
}
function placeOf(document: TextDocument, position: QueryPosition): Place {
  const offset = document.offsetAt(position);
  const before = document.getText().slice(0, offset);
  const typed = /(?<![\p{L}\p{N}_$])[\p{L}\p{N}_$]*$/u.exec(before)?.[0] ?? '';
  const qualifier = /(?<![\p{L}\p{N}_$."`])([\p{L}\p{N}_$."`]+)(?<=\.)$/u.exec(
    before.slice(0, before.length - typed.length),
  )?.[1];
  return { document, offset, typed, ...(qualifier ? { qualifier: bare(qualifier).slice(0, -1) } : {}) };
}

/* What may stand at a place, as the parser says it. It knows nothing after a finished statement or in an empty text,
   so there it is asked with a letter put in, as if a name was begun. */
function suggested(parser: Parser, place: Place): Suggestions | null {
  const text = place.document.getText();
  const ask = (of: string, offset: number): Suggestions | null => {
    const at = TextDocument.create('', 'sql', 1, of).positionAt(offset);
    return quietly(() =>
      parser.getSuggestionAtCaretPosition(of, { lineNumber: at.line + 1, column: at.character + 1 }),
    );
  };
  const asked = place.typed ? ask(text, place.offset) : null;
  return asked?.keywords.length || asked?.syntax.length
    ? asked
    : ask(`${text.slice(0, place.offset)}x${text.slice(place.offset)}`, place.offset + 1);
}

interface Offered {
  readonly label: string;
  readonly kind: number;
  readonly detail?: string;
  readonly documentation?: string;
  readonly inserts?: string;
}
const columnsOffered = (table: Table): Offered[] =>
  table.columns.map(({ name, type }) => ({
    label: name,
    kind: KIND.column,
    detail: type ? `${type}, ${table.name}` : table.name,
  }));

/* the columns the text uses of a table, by the name it calls the table: what is known of one no schema creates */
function usedOf(text: string, called: string, typed: string): Offered[] {
  const name = called.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');
  const used = new Set(
    [...text.matchAll(new RegExp(`(?<![\\p{L}\\p{N}_.])${name}\\.([\\p{L}_][\\p{L}\\p{N}_]*)`, 'giu'))].map(
      one => one[1] ?? '',
    ),
  );
  used.delete(typed);
  return [...used].map(label => ({ label, kind: KIND.column, detail: `used of ${called}` }));
}

function offeredAt(parser: Parser, place: Place, tables: readonly Table[]): Offered[] {
  const text = place.document.getText();
  const { line, character } = place.document.positionAt(place.offset);
  const names = namedAt(parser, text, line + 1, character + 1);
  const tableOf = (name: string): Table | undefined =>
    tables.find(one => same(one.name, name)) ?? tables.find(one => same(lastOf(one.name), lastOf(name)));
  const { qualifier } = place;
  if (qualifier !== undefined) {
    const called = names.find(one =>
      one.alias ? same(one.alias, qualifier) : same(lastOf(one.table), lastOf(qualifier)),
    );
    const table = tableOf(called?.table ?? qualifier);
    const under = tables
      .filter(one => startsWith(one.name, `${qualifier}.`))
      .map(one => ({ label: one.name.slice(qualifier.length + 1), kind: KIND.table, detail: 'table' }));
    return [...(table ? columnsOffered(table) : usedOf(text, qualifier, place.typed)), ...under];
  }
  const can = suggested(parser, place);
  const syntax = new Set((can?.syntax ?? []).map(one => one.syntaxContextType));
  const offered: Offered[] = [];
  if (syntax.has(EntityContextType.COLUMN)) {
    for (const { table, alias } of names) {
      const known = tableOf(table);
      offered.push(...(known ? columnsOffered(known) : []));
      offered.push({ label: alias ?? lastOf(table), kind: KIND.alias, detail: table });
    }
  }
  if (syntax.has(EntityContextType.TABLE) || syntax.has(EntityContextType.VIEW)) {
    offered.push(...tables.map(one => ({ label: one.name, kind: KIND.table, detail: 'table' })));
    offered.push(
      ...names
        .filter(one => !tableOf(one.table) && one.table !== place.typed)
        .map(one => ({ label: one.table, kind: KIND.table, detail: 'used in this query' })),
    );
  }
  if (syntax.has(EntityContextType.COLUMN)) {
    offered.push(
      ...FUNCTIONS.map(({ name, takes, about }) => ({
        label: name,
        kind: KIND.function,
        detail: `${name}(${takes})`,
        documentation: about,
      })),
    );
  }
  /* the keywords are written as the person writes them: in small letters where the text has them so */
  const small = place.typed ? place.typed === place.typed.toLowerCase() : !/\b(?:SELECT|WITH|FROM|CREATE)\b/.test(text);
  offered.push(
    ...(can?.keywords ?? []).map(word => ({ label: small ? word.toLowerCase() : word, kind: KIND.keyword })),
  );
  return offered;
}

function complete(parser: Parser, document: TextDocument, position: QueryPosition, tables: readonly Table[]): object[] {
  const place = placeOf(document, position);
  if (inWords(document.getText().slice(0, place.offset))) {
    return [];
  }
  const range = { start: document.positionAt(place.offset - place.typed.length), end: position };
  const seen = new Set<string>();
  return offeredAt(parser, place, tables)
    .filter(({ label }) => {
      const key = label.toLowerCase();
      const fits = startsWith(label, place.typed) || startsWith(lastOf(label), place.typed);
      return fits && !seen.has(key) && !!seen.add(key);
    })
    .slice(0, MOST_OFFERED)
    .map(({ label, kind, detail, documentation }, at) => ({
      label,
      kind,
      ...(detail ? { detail } : {}),
      ...(documentation ? { documentation } : {}),
      sortText: String(at).padStart(3, '0'),
      textEdit: { range, newText: label },
    }));
}

const columnsSaid = (table: Table): string =>
  table.columns.map(({ name, type }) => `- \`${name}\`${type ? ` ${type}` : ''}`).join('\n');

function describe(
  parser: Parser,
  document: TextDocument,
  position: QueryPosition,
  tables: readonly Table[],
): object | null {
  const text = document.getText();
  const offset = document.offsetAt(position);
  const from = offset - (/(?<![\p{L}\p{N}_$])[\p{L}\p{N}_$]*$/u.exec(text.slice(0, offset))?.[0].length ?? 0);
  const word = /^[\p{L}\p{N}_$]+/u.exec(text.slice(from))?.[0];
  if (!word || inWords(text.slice(0, from))) {
    return null;
  }
  const range = { start: document.positionAt(from), end: document.positionAt(from + word.length) };
  const says = (value: string): object => ({ contents: { kind: 'markdown', value }, range });
  const called = FUNCTIONS.find(one => same(one.name, word));
  if (called && /^\s*\(/.test(text.slice(from + word.length))) {
    return says(`\`${called.name}(${called.takes})\`\n\n${called.about}`);
  }
  const names = namedAt(parser, text, position.line + 1, position.character + 1);
  const qualifier = /(?<![\p{L}\p{N}_$])([\p{L}\p{N}_$]+)["`]?\.["`]?$/u.exec(text.slice(0, from))?.[1];
  const tableOf = (name: string): Table | undefined =>
    tables.find(one => same(one.name, name)) ?? tables.find(one => same(lastOf(one.name), lastOf(name)));
  const isTable = names.find(
    one => (one.alias && !qualifier && same(one.alias, word)) || same(lastOf(one.table), word),
  );
  if (isTable) {
    const table = tableOf(isTable.table);
    const title = `**${isTable.table}**${isTable.alias && same(isTable.alias, word) ? `, called ${isTable.alias} here` : ''}`;
    return says(table?.columns.length ? `${title}\n\n${columnsSaid(table)}` : title);
  }
  const among = qualifier
    ? names.filter(one => (one.alias ? same(one.alias, qualifier) : same(lastOf(one.table), qualifier)))
    : names;
  for (const { table } of among) {
    const known = tableOf(table);
    const column = known?.columns.find(one => same(one.name, word));
    if (known && column) {
      return says(`\`${column.name}\`${column.type ? ` ${column.type}` : ''}\n\nA column of **${known.name}**.`);
    }
  }
  return null;
}

export const work: ToolWork = {
  run: request => {
    const asked = request as Partial<QueryAsked> | null;
    if (typeof asked?.text !== 'string' || !DOES.has(String(asked.do))) {
      throw new Error('The SQL language was asked something it does not answer.');
    }
    const dialect = dialectOf(asked.text, asked.dialect);
    const parser = parserOf(dialect);
    if (asked.do === 'check') {
      /* the parser says the same of a place more than once */
      const said = new Set<string>();
      return quietly(() => parser.validate(asked.text ?? ''))
        .filter(one => {
          const key = `${one.startLine}:${one.startColumn}:${one.message}`;
          return !said.has(key) && !!said.add(key);
        })
        .slice(0, MOST_FINDINGS)
        .map(one => ({
          range: {
            start: { line: one.startLine - 1, character: one.startColumn - 1 },
            end: { line: one.endLine - 1, character: Math.max(one.endColumn - 1, 0) },
          },
          severity: 1,
          message: one.message,
        }));
    }
    if (!asked.position) {
      return null;
    }
    const document = TextDocument.create('file:///query.sql', 'sql', 1, asked.text);
    const tables = [...schemaOf(dialect, asked.schema), ...createdIn(parser, asked.text)];
    return asked.do === 'complete'
      ? complete(parser, document, asked.position, tables)
      : describe(parser, document, asked.position, tables);
  },
};
