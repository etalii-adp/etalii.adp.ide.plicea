/* Reads a Cargo.toml into its package, its workspace and its dependencies. */
import {
  type CargoDependency,
  type CargoField,
  type CargoFields,
  type CargoFinding,
  type CargoUse,
  EDITIONS,
  FIELDS,
  RESOLVERS,
  TABLES,
  USES,
} from './cargo-fields';
import {
  type TomlNode,
  booleanOf,
  nodeOf,
  placeIn,
  readToml,
  stringOf,
  stringsOf,
} from '../../library-toml/0.0.1/public';

/** A feature of the package, with what it turns on. */
export interface CargoFeature {
  readonly name: string;
  readonly enables: readonly string[];
  readonly line: number;
}
/** A target the file declares ([lib], [[bin]], [[test]]), beside those cargo finds by their files. */
export interface CargoDeclared {
  readonly kind: 'lib' | 'bin' | 'test';
  readonly name: string;
  readonly path: string;
}
/** A folder of the workspace's crates, as written: a path, which may hold a * for every folder there. */
export interface CargoMember {
  readonly path: string;
  readonly line: number;
}
export interface CargoWorkspace {
  readonly members: readonly CargoMember[];
  readonly exclude: readonly string[];
  readonly resolver: string;
  readonly fields: CargoFields;
  readonly dependencies: readonly CargoDependency[];
}
export interface CargoPackage {
  readonly fields: CargoFields;
  /* the fields it takes from its workspace (version.workspace = true) */
  readonly inherited: readonly CargoField[];
}
/** What a Cargo.toml holds. */
export interface CargoToml {
  /* whether it was read as TOML; nothing else holds where it was not */
  readonly read: boolean;
  readonly package?: CargoPackage;
  readonly workspace?: CargoWorkspace;
  readonly dependencies: readonly CargoDependency[];
  readonly features: readonly CargoFeature[];
  readonly declared: readonly CargoDeclared[];
  readonly findings: readonly CargoFinding[];
}

/* the names cargo takes for a package and for a feature */
export const CRATE_NAME = /^[\p{XID_Start}_][\p{XID_Continue}-]*$/u;
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
/* a requirement of versions, as ^1.2, >=1, <2, 1.* or * */
const PART =
  '(?:\\^|~|=|>=?|<=?)?\\s*(?:\\d+(?:\\.(?:\\d+|\\*|x))?(?:\\.(?:\\d+|\\*|x))?(?:-[0-9A-Za-z.-]+)?(?:\\+[0-9A-Za-z.-]+)?|\\*)';
export const REQUIREMENT = new RegExp(`^\\s*${PART}(?:\\s*,\\s*${PART})*\\s*,?\\s*$`);
const RUST_VERSION = /^\d+\.\d+(?:\.\d+)?$/;

/* reads the parts of a file, and keeps what is wrong with them */
class Manifest {
  readonly findings: CargoFinding[] = [];
  private readonly text: string;
  private readonly root: TomlNode;
  constructor(text: string, root: TomlNode) {
    this.text = text;
    this.root = root;
  }

  parts(): Omit<CargoToml, 'read' | 'findings'> {
    const packaged = nodeOf(this.root, ['package']);
    const shared = nodeOf(this.root, ['workspace']);
    const workspace = shared ? this.workspace(shared) : undefined;
    const own = packaged ? this.package(packaged, workspace) : undefined;
    const dependencies = this.dependencies(this.root);
    for (const [platform, node] of nodeOf(this.root, ['target'])?.children ?? []) {
      dependencies.push(...this.dependencies(node, platform));
    }
    const features = this.features(dependencies);
    if (!packaged && !shared) {
      this.say('error', 'It has neither a [package] nor a [workspace], and cargo reads only a file with one of them.');
    }
    if (!packaged && shared) {
      for (const key of [...Object.values(TABLES), 'features', 'lib', 'bin', 'test', 'target']) {
        const node = this.root.children.get(key);
        if (node) {
          this.say('error', `A workspace without a [package] has no ${key}: they belong to its crates.`, node);
        }
      }
      if (workspace && !workspace.resolver) {
        this.say(
          'warning',
          'The workspace names no resolver, so cargo takes the oldest one: set resolver to "3", or "2" for an edition before 2024.',
          shared,
        );
      }
    }
    return {
      ...(own ? { package: own } : {}),
      ...(workspace ? { workspace } : {}),
      dependencies,
      features,
      declared: this.declared(),
    };
  }

  private say(severity: CargoFinding['severity'], message: string, node?: TomlNode): void {
    this.findings.push({ severity, message, ...placeIn(this.text, node?.offset ?? 0) });
  }
  private lineOf(node: TomlNode): number {
    return placeIn(this.text, node.offset).line;
  }

  private package(node: TomlNode, workspace?: CargoWorkspace): CargoPackage {
    const { fields, inherited } = this.fields(node);
    if (!fields.name) {
      this.say('error', 'The package has no name.', node);
    }
    if (!fields.edition && !inherited.includes('edition')) {
      this.say('warning', 'The package names no edition, so it is built as Rust 2015: set edition to "2024".', node);
    }
    /* a package at the root of a workspace takes them from the same file */
    for (const field of workspace ? inherited : []) {
      if (workspace?.fields[field] === undefined) {
        this.say('error', `It takes ${field} from the workspace, which has none.`, node.children.get(field));
      }
    }
    return { fields, inherited };
  }

  /* the fields of [package] or [workspace.package], each held to its form */
  private fields(node: TomlNode): { fields: CargoFields; inherited: CargoField[] } {
    const fields: Partial<Record<CargoField, string>> = {};
    const inherited: CargoField[] = [];
    for (const field of FIELDS) {
      const held = node.children.get(field);
      if (!held) {
        continue;
      }
      if (booleanOf(held.children.get('workspace')) && field !== 'name') {
        inherited.push(field);
        continue;
      }
      const value = stringOf(held);
      if (value === undefined) {
        this.say('error', `Its ${field} is no text.`, held);
        continue;
      }
      fields[field] = value;
      const refused = refusedField(field, value);
      if (refused) {
        this.say('error', refused, held);
      }
    }
    return { fields, inherited };
  }

  private workspace(node: TomlNode): CargoWorkspace {
    const members: CargoMember[] = [];
    const listed = node.children.get('members');
    if (listed && !listed.value?.items) {
      this.say('error', 'The members of the workspace are no list of folders.', listed);
    }
    for (const one of listed?.value?.items ?? []) {
      const place = placeIn(this.text, one.span.start);
      const path = one.kind === 'string' ? String(one.value) : '';
      if (!path.trim()) {
        this.findings.push({ severity: 'error', message: 'A member is no path of a folder.', ...place });
      } else if (members.some(other => other.path === path)) {
        this.findings.push({ severity: 'warning', message: `The member ${path} is named twice.`, ...place });
      } else {
        members.push({ path, line: place.line });
      }
    }
    const resolver = node.children.get('resolver');
    const chosen = stringOf(resolver) ?? '';
    if (resolver && !(RESOLVERS as readonly string[]).includes(chosen)) {
      this.say('error', `The resolver is one of ${RESOLVERS.map(one => `"${one}"`).join(', ')}.`, resolver);
    }
    const shared = node.children.get('package');
    return {
      members,
      exclude: stringsOf(node.children.get('exclude')) ?? [],
      resolver: chosen,
      fields: shared ? this.fields(shared).fields : {},
      dependencies: this.dependenciesIn(node.children.get('dependencies'), 'run'),
    };
  }

  private dependencies(node: TomlNode, platform?: string): CargoDependency[] {
    return USES.flatMap(use => this.dependenciesIn(node.children.get(TABLES[use]), use, platform));
  }
  private dependenciesIn(table: TomlNode | undefined, use: CargoUse, platform?: string): CargoDependency[] {
    if (table?.value && table.value.kind !== 'inline') {
      this.say('error', `Its ${TABLES[use]} are no table of crates.`, table);
      return [];
    }
    return [...(table?.children ?? [])].map(([name, node]) => this.dependency(name, node, use, platform));
  }
  private dependency(name: string, node: TomlNode, use: CargoUse, platform?: string): CargoDependency {
    const whole = stringOf(node);
    const textAt = (key: string): string => stringOf(node.children.get(key)) ?? '';
    const version = whole ?? textAt('version');
    const inherited = booleanOf(node.children.get('workspace')) ?? false;
    const [path, git] = [textAt('path'), textAt('git')];
    if (whole === undefined && node.value && node.value.kind !== 'inline') {
      this.say('error', `${name} is neither the versions that fit nor a table of where it comes from.`, node);
    } else if (!version && !path && !git && !inherited) {
      this.say(
        'error',
        `${name} says neither its versions, a path, a git repository nor that the workspace has it.`,
        node,
      );
    } else if (version && !REQUIREMENT.test(version)) {
      this.say('error', `The versions of ${name}, ${version}, are none cargo reads, as 1.2 or >=1.2, <3.`, node);
    }
    return {
      name,
      use,
      ...(platform === undefined ? {} : { platform }),
      version,
      path,
      git,
      inherited,
      optional: booleanOf(node.children.get('optional')) ?? false,
      features: stringsOf(node.children.get('features')) ?? [],
      line: this.lineOf(node),
    };
  }

  private features(dependencies: readonly CargoDependency[]): CargoFeature[] {
    const table = this.root.children.get('features');
    const found: CargoFeature[] = [];
    const names = new Set([
      ...(table?.children.keys() ?? []),
      ...dependencies.filter(one => one.optional).map(one => one.name),
    ]);
    const crates = new Set(dependencies.map(one => one.name));
    for (const [name, node] of table?.children ?? []) {
      const enables = stringsOf(node);
      if (!enables) {
        this.say('error', `The feature ${name} is no list of what it turns on.`, node);
        continue;
      }
      for (const one of enables) {
        /* dep:serde is a crate, serde/derive or serde?/derive a feature of one, else a feature of this package */
        const crate = /^dep:(.+)$/.exec(one)?.[1] ?? /^([^/?]+)\??\//.exec(one)?.[1];
        if (crate ? !crates.has(crate) : !names.has(one)) {
          this.say(
            'error',
            `The feature ${name} turns on ${one}, which is ${crate ? 'of no crate it depends on' : 'neither a feature nor an optional dependency'}.`,
            node,
          );
        }
      }
      found.push({ name, enables, line: this.lineOf(node) });
    }
    return found;
  }

  private declared(): CargoDeclared[] {
    const lib = this.root.children.get('lib');
    const several = (['bin', 'test'] as const).flatMap(kind =>
      (this.root.children.get(kind)?.tables ?? []).map(one => this.target(kind, one)),
    );
    return [...(lib ? [this.target('lib', lib)] : []), ...several];
  }
  private target(kind: CargoDeclared['kind'], node: TomlNode): CargoDeclared {
    const name = stringOf(node.children.get('name')) ?? '';
    if (!name && kind !== 'lib') {
      this.say('error', `A [[${kind}]] has no name.`, node);
    }
    return { kind, name, path: cratePathOf(stringOf(node.children.get('path')) ?? '') };
  }
}

/* why a field cannot have a value; nothing where it can */
export function refusedField(field: CargoField, value: string): string | undefined {
  if (field === 'name' && !CRATE_NAME.test(value)) {
    return `cargo takes no package called ${value || 'nothing'}: a name holds letters, digits, - and _, and starts with no digit.`;
  }
  if (field === 'version' && !SEMVER.test(value)) {
    return `Its version ${value} is no semantic version, as 1.2.3.`;
  }
  if (field === 'edition' && !(EDITIONS as readonly string[]).includes(value)) {
    return `Its edition is ${value}, where Rust has ${[...EDITIONS].reverse().join(', ')}.`;
  }
  if (field === 'rust-version' && !RUST_VERSION.test(value)) {
    return `Its rust-version ${value} is no version of Rust, as 1.85.`;
  }
  return undefined;
}

/** Reads a Cargo.toml: what it holds, and what is wrong with it, each on its line. */
export function readCargoToml(text: string): CargoToml {
  const document = readToml(text);
  if (document.faults.length) {
    return {
      read: false,
      dependencies: [],
      features: [],
      declared: [],
      findings: document.faults.map(fault => ({
        severity: 'error',
        message: `It cannot be read as TOML: ${fault.message}`,
        ...placeIn(text, fault.offset),
      })),
    };
  }
  const manifest = new Manifest(text, document.root);
  const parts = manifest.parts();
  return { read: true, ...parts, findings: [...manifest.findings].sort((a, b) => a.line - b.line) };
}

/** A path as a Cargo.toml writes it: from the file's folder, with forward slashes, no ./ before it and no Cargo.toml
    after it. */
export const cratePathOf = (path: string): string =>
  path
    .trim()
    .replaceAll('\\', '/')
    .replace(/^(?:\.\/)+/, '')
    .replace(/(?:^|\/)Cargo\.toml$/i, '')
    .replace(/(?<!\/)\/+$/, '');
