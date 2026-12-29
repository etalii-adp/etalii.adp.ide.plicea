/* Reads a tool Plicea comes with from its source, for a copy of it: what its tool.ts says becomes an .adpt document
   again, and its files are handed over as they are. The tool.ts is read and not run, so that this works everywhere. */
import { type AppliesTo, type BuilderDocument, type NeededTool, type Reaches, type ToolIs, whole } from '../document';
import type { Copied } from '../format/work';
import { saysOf } from './api';
import type { Compiler, TypeScript } from './compiler';
import type { Plicea } from './plicea';

type Known = Record<string, unknown>;
class Unread extends Error {}

/* reads what the constants of a file hold, where they are written out */
class Reader {
  private readonly held = new Map<string, unknown>([['REPOSITORY', 'git:repository']]);
  readonly missed: string[] = [];
  private readonly ts: TypeScript;
  constructor(ts: TypeScript) {
    this.ts = ts;
  }

  read(path: string, text: string): ReadonlyMap<string, unknown> {
    const { ts } = this;
    const file = ts.createSourceFile(path, text, ts.ScriptTarget.ES2022, true);
    for (const statement of file.statements) {
      if (!ts.isVariableStatement(statement)) {
        continue;
      }
      for (const one of statement.declarationList.declarations) {
        if (ts.isIdentifier(one.name) && one.initializer) {
          this.held.set(one.name.text, this.value(one.initializer, one.name.text));
        }
      }
    }
    return this.held;
  }
  private value(node: Compiler.Expression, where: string): unknown {
    const { ts } = this;
    if (ts.isAsExpression(node) || ts.isSatisfiesExpression(node) || ts.isParenthesizedExpression(node)) {
      return this.value(node.expression, where);
    }
    if (ts.isStringLiteralLike(node)) {
      return node.text;
    }
    if (ts.isNumericLiteral(node)) {
      return Number(node.text);
    }
    if (node.kind === ts.SyntaxKind.TrueKeyword || node.kind === ts.SyntaxKind.FalseKeyword) {
      return node.kind === ts.SyntaxKind.TrueKeyword;
    }
    if (ts.isArrayLiteralExpression(node)) {
      return node.elements.flatMap(one =>
        ts.isSpreadElement(one) ? (this.value(one.expression, where) as unknown[]) : [this.value(one, where)],
      );
    }
    if (ts.isIdentifier(node) && this.held.has(node.text)) {
      return this.held.get(node.text);
    }
    if (ts.isObjectLiteralExpression(node)) {
      return this.members(node, where);
    }
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.PlusToken) {
      return `${String(this.value(node.left, where))}${String(this.value(node.right, where))}`;
    }
    this.missed.push(`${where}: ${node.getText().slice(0, 200)}`);
    return undefined;
  }
  private members(node: Compiler.ObjectLiteralExpression, where: string): Known {
    const { ts } = this;
    const made: Known = {};
    for (const one of node.properties) {
      if (ts.isSpreadAssignment(one)) {
        Object.assign(made, this.value(one.expression, where));
      } else if (ts.isShorthandPropertyAssignment(one)) {
        made[one.name.text] = this.held.get(one.name.text);
      } else if (ts.isPropertyAssignment(one) && !ts.isComputedPropertyName(one.name)) {
        const name = one.name.text;
        made[name] = this.value(one.initializer, `${where}.${name}`);
      } else {
        this.missed.push(`${where}: ${one.getText().slice(0, 200)}`);
      }
    }
    return made;
  }
}

const IS: Readonly<Record<string, ToolIs>> = { Diagram: 'diagram', Designer: 'designer', Editor: 'editor' };
/* what the document has a field for, of the kind and of the rest, so that what is left is kept as it is */
const KIND_FIELDS = [
  'name',
  'formerly',
  'label',
  'icon',
  'colour',
  'stored',
  'also',
  'tool',
  'word',
  'takes',
  'files',
  'text',
  'holdsFiles',
  'holdsGroups',
  'everywhere',
  'adopts',
];
const FIELDS = ['kind', 'at', 'needs', 'runsOn', 'tag', 'io', 'addedTo'];
const without = (of: Known, fields: readonly string[]): Known | undefined => {
  const rest = Object.entries(of).filter(([key, value]) => !fields.includes(key) && value !== undefined);
  return rest.length ? Object.fromEntries(rest) : undefined;
};
const flags = (of: Known, names: readonly string[]): Known =>
  Object.fromEntries(names.filter(name => of[name] === true).map(name => [name, true]));

/* the document what a tool says of itself is written from (format/statement.ts, the other way around) */
function documentOf(tool: string, version: string, said: Known, short: string | undefined): BuilderDocument {
  const kind = said.kind as Known | undefined;
  const named = said.named as Known | undefined;
  const addedTo = said.addedTo as { label?: string; kinds?: string[] } | undefined;
  const discovery = (said.discovery ?? {}) as Known;
  const stored = kind?.stored;
  const to: AppliesTo = !kind ? (addedTo ? 'items' : 'nothing') : typeof stored === 'string' ? 'file' : 'folder';
  const kindRest = kind && without(kind, KIND_FIELDS);
  const namedRest = named && without(named, ['name', 'says', 'formerly', 'label']);
  const discoveryRest = without(discovery, ['purpose', 'about', 'keywords']);
  const rest = without(said, [...FIELDS, 'named', 'discovery']);
  const more = {
    ...rest,
    ...(namedRest ? { named: namedRest } : {}),
    ...(discoveryRest ? { discovery: discoveryRest } : {}),
  };
  return whole({
    builder: 1,
    name: kind?.label ?? named?.label ?? said.label ?? addedTo?.label ?? tool,
    tool,
    version,
    is: IS[String(kind?.word)] ?? 'none',
    about: discovery.about ?? '',
    purpose: discovery.purpose ?? 'think',
    keywords: discovery.keywords ?? [],
    ...(said.tag ? { tag: said.tag } : {}),
    icon: kind?.icon ?? 'puzzle',
    colour: kind?.colour ?? 'blue',
    from: { tool, version },
    applies: {
      to,
      ...(typeof stored === 'string' ? { file: stored } : Array.isArray(stored) ? { holds: stored } : {}),
      ...(addedTo ? { kinds: addedTo.kinds } : {}),
      ...(kind?.also ? { also: kind.also } : {}),
      ...(kind?.takes ? { takes: kind.takes } : {}),
      ...(kind ? flags(kind, ['holdsFiles', 'holdsGroups', 'text', 'everywhere', 'adopts']) : {}),
    },
    runsOn: said.runsOn ?? ['web', 'local'],
    needs: (said.needs as NeededTool[] | undefined) ?? [],
    ...(said.io ? { reaches: said.io as Reaches } : {}),
    ...(short ? { short } : {}),
    ...(typeof said.at === 'number' ? { at: said.at } : {}),
    ...(kindRest ? { kind: kindRest } : {}),
    ...(Object.keys(more).length ? { more } : {}),
  });
}

/** What a tool Plicea comes with is made of. */
export function copied(ts: TypeScript, known: Plicea, tool: string): Copied {
  const folder = known.tools.get(tool);
  const text = folder && known.files[`${folder}/tool.ts`];
  if (!folder || !text) {
    throw new Unread(`Plicea comes with no tool ${tool}. tool_builder_list_tools says which there are.`);
  }
  const reader = new Reader(ts);
  const said = (reader.read('tool.ts', text).get('tool') ?? {}) as Known;
  const at = `${folder}/`;
  const files = Object.fromEntries(
    Object.entries(known.files)
      .filter(([path]) => path.startsWith(at) && !/\/(?:tool\.ts|package\.json)$/.test(path))
      .map(([path, one]) => [path.slice(at.length), one]),
  );
  return {
    doc: documentOf(tool, folder.slice(folder.lastIndexOf('/') + 1), said, saysOf(known, folder)),
    files,
    deeper: folder.split('/').length - 5,
    missed: reader.missed,
  };
}
