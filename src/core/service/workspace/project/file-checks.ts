/* What is wrong with the files of a project's elements: an element's own file that holds a conflict, is no text or
   cannot be read by its tool, a web page, and what the checks of the tools find in any of them. A file is looked at
   when it is another than it was; what is wrong with it is kept with the element (Node.wrong), and what a tool finds in
   it beside the elements (findings.ts). */
import * as text from '../files/text';
import type { Kind } from '../../../storage/gen/adp/storage/v1/catalogue_pb';
import { type DiskError, conflictError, hasConflictMarkers, join } from '../../../disk/errors';
import { type DocumentRead, textFormOf } from '../../../loader/documents';
import { userTools } from '../../../loader/set';
import { toolOf as typeOf } from '../../../platform/kind';
import { keptNames } from '../../../storage/rules/names-and-paths';
import { readBytes } from '../../../files';
import { folderOf } from '../../making/project';
import type { Settles, Whole } from '../filled';
import { type Node, toolsAdded } from '../nodes';
import { BesideFiles } from './beside-files';
import { Findings } from './findings';
import { lookAt } from './look';
import { type Looked, keptEndings, keptOf } from './looked';
import { checkPage } from './page';
import { spelledNow } from '../../../platform/texts/former-keys';

/* what the checks ask of the project the elements are in (project.ts) */
interface CheckedProject {
  readonly settles?: Settles | undefined;
  readonly heldAt: Whole;
  kind: (node: Node) => Kind | undefined;
  kindNamed: (name: string) => Kind | undefined;
  kindOfType: (type: string) => Kind | undefined;
  calledOf: (node: Node) => string;
  at: (path: string) => Node | undefined;
  absolute: (path: string) => Promise<string>;
  readFilled: (file: string) => Promise<Uint8Array>;
}

/* What a tool finds unreadable in the text of a file: it holds nothing, it is not JSON, or it is JSON and not what the
   tool reads, which the tool's own folder says (client/reads.ts). Each is said in its own words. */
function unreadBy(kind: Kind, read: string): string | undefined {
  if (!read.trim()) {
    return 'It is empty.';
  }
  const form = textFormOf(kind.type);
  let document: unknown;
  try {
    document = form ? form.read(read) : spelledNow(JSON.parse(read));
  } catch (error) {
    const why = error instanceof Error ? error.message : String(error);
    return form ? why : `It is not JSON: ${why}`;
  }
  const fault = userTools().reads[kind.name]?.(document);
  return fault ? `It is not what its tool reads: ${fault}.` : undefined;
}
const unreadable = (path: string, itemId: string, why: string): DiskError => ({
  code: 'unreadable-document',
  message: `${path} cannot be read${why}`,
  paths: [path],
  itemId,
});

/** The checks of the files of one project's elements. */
export class FileChecks {
  readonly findings: Findings;
  readonly beside: BesideFiles;
  private readonly project: CheckedProject;

  constructor(project: CheckedProject) {
    this.project = project;
    this.findings = new Findings(kind => project.kindNamed(kind)?.type);
    this.beside = new BesideFiles(async path => readBytes(await project.absolute(path)));
  }

  /* The file an element is written in, which is looked at for what is wrong with it: its own, or, of one that is kept
     as the files of its folder, its document, the first of them, under its former name where it still has that; none
     for a level, which has no document, and for a web page, whose files are read together (page.ts). */
  writtenIn(node: Node): string | undefined {
    if (!node.found.folder) {
      return node.path;
    }
    const kind = this.project.kind(node);
    if (!kind || folderOf(kind)) {
      return undefined;
    }
    const [document] = keptNames(kind.storedFiles, this.project.calledOf(node));
    const there = node.held?.files;
    if (document === undefined) {
      return undefined;
    }
    const former = there?.includes(document) ? undefined : kind.alsoSuffixes.find(older => there?.includes(older));
    return join(node.path, former ?? document);
  }
  /* the element that is written in a file */
  writtenAt(path: string): Node | undefined {
    const node = this.project.at(path) ?? this.project.at(path.slice(0, Math.max(path.lastIndexOf('/'), 0)));
    return node && this.writtenIn(node) === path ? node : undefined;
  }

  /* Checks an element's own file, or the files of a web page. folder is where the files of its level are, where that is
     known; again checks a file that is as it was. */
  async check(node: Node, folder?: string, again = false): Promise<void> {
    const path = this.writtenIn(node);
    if (path === undefined) {
      return checkPage(this.project, node);
    }
    const looked = node.out ? undefined : await this.look(node, path, folder, again);
    if (!looked) {
      return;
    }
    node.seen = looked.seen;
    node.wrong = undefined;
    /* what was found in it is found again, where it is still read */
    this.findings.clear(path);
    const keys = node.found.keys ? { keys: node.found.keys } : {};
    if (looked.start) {
      await this.findings.check(path, node.id, this.project.kind(node)?.name, { start: looked.start, ...keys });
    }
    if (!looked.read) {
      return;
    }
    node.wrong = this.wrongIn(node, path, looked.read);
    if (!node.wrong && 'text' in looked.read) {
      await this.findings.check(path, node.id, this.project.kind(node)?.name, {
        text: looked.read.text,
        ...keys,
        ...this.beside.readerOf(path),
      });
    }
  }
  /* what the file of an element is by now; nothing where it is as it was, or cannot be looked at */
  private async look(node: Node, path: string, folder: string | undefined, again: boolean): Promise<Looked | null> {
    try {
      /* a file that was listed in a folder of the project and leads nowhere else is where its folder is */
      const file =
        folder && !node.found.folder && !/[\\/]/.test(node.found.disk)
          ? join(folder, node.found.disk)
          : await this.project.absolute(path);
      const { settles, heldAt } = this.project;
      const binary = !!this.project.kind(node)?.binary;
      const looked = await lookAt({ node, file, again, binary, settles, heldAt });
      return looked.seen === node.seen && !again ? null : looked;
    } catch {
      return null;
    }
  }
  /* what is wrong with an element's own file as it was read */
  private wrongIn(node: Node, path: string, read: ReturnType<typeof text.read>): DiskError | undefined {
    if ('notText' in read) {
      return unreadable(path, node.id, `. ${read.notText}`);
    }
    if (hasConflictMarkers(read.text)) {
      return conflictError(path, node.id);
    }
    /* A tool that reads the text of its file as it is reads any text, and so does the text editor. */
    const kind = this.project.kind(node);
    const strict = kind?.files && kind.tool && kind.tool !== 'code' && !kind.text;
    const why = strict ? unreadBy(kind, read.text) : undefined;
    return why ? { ...unreadable(path, node.id, ` by its tool. ${why}`), asText: true } : undefined;
  }

  /* Checks a document that is an .adp of its own, as it was read with its level, and answers what keeps its tool from
     reading it: a document its file reads as and its tool does not read whole is an error of its own, named by what
     identifies it, and repaired as text. What its tool finds wrong in one it reads is a warning of its own. One whose
     file is YAML of its tool's document is looked at with the other files (check). */
  async checkDocument(path: string, read: DocumentRead): Promise<DiskError | undefined> {
    if ('error' in read) {
      this.findings.clear(path);
      return undefined;
    }
    const { identity, document } = read;
    if (textFormOf(identity.kind)) {
      return undefined;
    }
    const kind = this.project.kindOfType(typeOf(identity.kind))?.name;
    const fault = userTools().reads[kind ?? '']?.(document);
    if (fault) {
      this.findings.clear(path);
      return {
        ...unreadable(path, identity.id, ` by its tool. It is not what its tool reads: ${fault}.`),
        asText: true,
      };
    }
    await this.findings.check(path, identity.id, kind, { document });
    return undefined;
  }

  /* The files the tools without a kind keep of the items they were added to (ToolNamed.keeps): each checked by its tool,
     as the document of a kind is, and what is wrong in it is a warning of the item. */
  async checkKept(node: Node): Promise<void> {
    const added = node.out ? [] : toolsAdded(node);
    const keepers = Object.entries(userTools().added ?? {}).filter(([type]) => added.includes(type));
    for (const ending of keptEndings()) {
      const names = keepers.flatMap(([, { name, keeps }]) =>
        keeps === ending && userTools().checks?.[name] ? [name] : [],
      );
      await this.checkKeptFile(node, keptOf(node, ending), names);
    }
  }
  /* checks one file that the tools of these names keep of an element */
  private async checkKeptFile(node: Node, path: string, names: readonly string[]): Promise<void> {
    const file = names.length ? await this.keptText(path) : undefined;
    this.findings.clear(path);
    if (file === undefined) {
      return;
    }
    if (hasConflictMarkers(file)) {
      this.findings.say(path, node.id, [{ message: conflictError(path, node.id).message, severity: 'error' }]);
      return;
    }
    /* tools that keep a file of one name each check it, and the one it is of finds what is wrong */
    for (const name of names) {
      if (!this.findings.has(path)) {
        await this.findings.check(path, node.id, name, { text: file });
      }
    }
  }
  private async keptText(path: string): Promise<string | undefined> {
    try {
      const bytes = await readBytes(await this.project.absolute(path));
      const read = text.tooLarge(bytes.length) ? undefined : text.read(bytes);
      return read && !('notText' in read) ? read.text : undefined;
    } catch {
      return undefined;
    }
  }
  /* the element a tool keeps a file of, by the path of that file */
  keptAt(path: string): Node | undefined {
    const level = this.project.at(path.split('/').slice(0, -1).join('/'));
    return keptEndings()
      .filter(ending => path.endsWith(ending))
      .flatMap(ending =>
        (level ? [level, ...(level.held?.children ?? [])] : []).filter(one => keptOf(one, ending) === path),
      )
      .at(0);
  }
}
