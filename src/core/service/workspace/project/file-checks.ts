/* What is wrong with the files of a project's elements: an element's own file that holds a conflict, is no text or
   cannot be read by its tool, a web page, and what the checks of the tools find in any of them. A file is looked at
   when it is another than it was; what is wrong with it is kept with the element (Node.wrong), and what a tool finds in
   it beside the elements (findings.ts). */
import * as text from '../files/text';
import type { Kind } from '../../../storage/gen/adp/storage/v1/catalogue_pb';
import { type DiskError, conflictError, hasConflictMarkers, join } from '../../../disk/errors';
import { type DocumentRead, textFormOf } from '../../../loader/documents';
import { userTools } from '../../../loader/set';
import { ignored } from '../../../log';
import { toolOf as typeOf } from '../../../platform/kind';
import { keptNames } from '../../../storage/rules/names-and-paths';
import { readBytes } from '../../../files';
import { folderOf } from '../../making/project';
import type { Settles, Whole } from '../filled';
import { type Node, toolsAdded } from '../nodes';
import { besideOf } from './beside-files';
import { Follows } from '../../../platform/service/follows';
import type { Turn } from '../checks/check-lanes';
import { type CheckedFile, type CheckFault, Findings } from './findings';
import { lookAt, saidWithLevel } from './look';
import { type Looked, keptEndings, keptOf } from './looked';
import { checkPage } from './page';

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
  /* a check that was let go ended: what is wrong in the project may be another */
  checkedLater: () => void;
}

const unreadable = (path: string, itemId: string, why: string): DiskError => ({
  code: 'unreadable-document',
  message: `${path} cannot be read${why}`,
  paths: [path],
  itemId,
});

const faultOf = (path: string, itemId: string, { why, stopped }: CheckFault): DiskError => ({
  ...unreadable(path, itemId, stopped ? ` by its tool now. ${why}` : ` by its tool. ${why}`),
  asText: true,
});
/* how long what waits for the checks does so while none of them ends */
const HELD_MS = 2000;
/* how many files wait for their check at most while more are read */
const HELD_MOST = 64;
/** Waits for a check, and answers whether it was let go before it ended. */
export async function heldFor(checking: Promise<unknown>, heldMs = HELD_MS): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      checking.then(() => false),
      new Promise<boolean>(go => {
        timer = setTimeout(go, heldMs, true);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/* a check that is done beside the reading of the project, and whether what waited for it went on without it */
interface BesideReading extends Turn {
  readonly path: string;
  wanted: boolean;
  letGo: boolean;
  ends: Promise<void>;
}

/** The checks of the files of one project's elements. */
export class FileChecks {
  readonly findings: Findings;
  /* what the check of each file read beside it, by the path of the file */
  readonly follows = new Follows();
  private readonly project: CheckedProject;
  private readonly checking = new Set<BesideReading>();
  /* the last check of each file, by its path: what an older one comes to is of no file that is there */
  private readonly latest = new Map<string, symbol>();

  constructor(project: CheckedProject) {
    this.project = project;
    this.findings = new Findings(kind => project.kindNamed(kind)?.type);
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
    node.wrong = looked.read && this.wrongIn(node, path, looked.read);
    /* the check that its level began of it still goes on, and is of the file as it is */
    if (saidWithLevel(node)) {
      return;
    }
    /* what was found in it is found again, where it is still read */
    this.forget(path);
    if (again) {
      this.findings.retry(path);
    }
    const keys = node.found.keys ? { keys: node.found.keys } : {};
    const { start, read } = looked;
    if (!start && (!read || node.wrong)) {
      return;
    }
    this.besides(path, async turn => {
      if (start) {
        await this.found(node, path, { start, ...keys }, turn);
      }
      if (turn.still() && read && 'text' in read && !node.wrong) {
        const kind = this.project.kind(node);
        /* A tool that reads the text of its file as it is reads any text, and so does the text editor. */
        const strict = !!(kind?.files && kind.tool && kind.tool !== 'code' && !kind.text);
        const beside = besideOf(path, this.follows, async at => readBytes(await this.project.absolute(at)));
        await this.found(node, path, { text: read.text, ...keys, strict, beside }, turn);
      }
    });
  }
  /* what its tool finds in the file of an element, and what keeps it from reading it */
  private async found(node: Node, path: string, file: CheckedFile, turn: Turn): Promise<void> {
    const fault = await this.findings.check(path, node.id, this.project.kind(node)?.name, file, turn);
    if (fault && turn.still()) {
      node.wrong = faultOf(path, node.id, fault);
    }
  }
  /* what was found in a file, and a check of it that is still going on, are of no file that is there */
  private forget(path: string): void {
    this.latest.delete(path);
    this.findings.clear(path);
    this.follows.forget(path);
  }
  /* Checks a file beside the reading of the project, which goes on meanwhile (settled). `still` says whether the file
     is the one that is checked, and not one that was read after it. */
  private besides(path: string, run: (turn: Turn) => Promise<void>): void {
    const mine = Symbol(path);
    this.latest.set(path, mine);
    const still = (): boolean => this.latest.get(path) === mine;
    const one: BesideReading = { path, still, wanted: false, letGo: false, ends: Promise.resolve() };
    one.ends = run(one)
      .catch(ignored('workspace/file-checks'))
      .finally(() => {
        this.checking.delete(one);
        if (still()) {
          this.latest.delete(path);
        }
        if (one.letGo) {
          this.project.checkedLater();
        }
      });
    this.checking.add(one);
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
    return undefined;
  }

  /* Checks a document that is an .adp of its own, as it was read with its level, beside the reading of it: the level is
     there before its documents were checked (settled). What keeps its tool from reading it is said to `wrong`: a
     document its file reads as and its tool does not read whole is an error of its own, named by what identifies it, and
     repaired as text. What its tool finds wrong in one it reads is a warning of its own. One whose file is YAML of its
     tool's document is looked at with the other files (check). */
  checkDocument(path: string, read: DocumentRead, wrong: (error: DiskError) => void): void {
    if ('error' in read) {
      this.forget(path);
      return;
    }
    const { identity, document } = read;
    if (textFormOf(identity.kind)) {
      return;
    }
    const kind = this.project.kindOfType(typeOf(identity.kind))?.name;
    this.besides(path, async turn => {
      const fault = await this.findings.check(path, identity.id, kind, { document, strict: true }, turn);
      if (fault && turn.still()) {
        wrong(faultOf(path, identity.id, fault));
      }
    });
  }
  /* Done once every file is checked, or once none of the checks that go on ended for a moment, as where one takes long:
     what such a one comes to is told once it ended. */
  settled(): Promise<void> {
    return this.ended(() => [...this.checking]);
  }
  /* As `settled`, but only of the checks that are begun from here on: whoever changes a file waits for what is found in
     that file, and not for the files of the project that are still to be checked since it was opened. Answers what
     waits for them. */
  fromHere(): () => Promise<void> {
    const before = new Set(this.checking);
    return () => this.ended(() => [...this.checking].filter(one => !before.has(one)));
  }
  /* as `settled`, but only of the check of one file, which goes before those of the others */
  settledOf(path: string): Promise<void> {
    for (const one of this.checking) {
      one.wanted ||= one.path === path;
    }
    return this.ended(() => [...this.checking].filter(one => one.path === path));
  }
  private async ended(going: () => BesideReading[]): Promise<void> {
    if (!(await this.fewerThan(1, going))) {
      for (const one of going()) {
        one.letGo = true;
      }
    }
  }
  /* Done once few enough files wait for their check that the next ones are read: the text of each is held until then. */
  async room(): Promise<void> {
    await this.fewerThan(HELD_MOST, () => [...this.checking]);
  }
  /* waits until fewer checks than a number go on, and answers whether they do: no where none ended for a moment */
  private async fewerThan(most: number, going: () => BesideReading[]): Promise<boolean> {
    for (let on = going(); on.length >= most; on = going()) {
      if (await heldFor(Promise.race(on.map(one => one.ends)))) {
        return false;
      }
    }
    return true;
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
    this.forget(path);
    if (file === undefined) {
      return;
    }
    if (hasConflictMarkers(file)) {
      this.findings.say(path, node.id, [{ message: conflictError(path, node.id).message, severity: 'error' }]);
      return;
    }
    this.besides(path, async turn => {
      /* tools that keep a file of one name each check it, and the one it is of finds what is wrong */
      for (const name of names) {
        if (turn.still() && !this.findings.has(path)) {
          const fault = await this.findings.check(path, node.id, name, { text: file }, turn);
          if (fault && turn.still()) {
            this.findings.say(path, node.id, [fault.why]);
          }
        }
      }
    });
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
