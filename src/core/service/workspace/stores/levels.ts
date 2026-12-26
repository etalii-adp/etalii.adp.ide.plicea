/* Levels, as the program answers it (FR-017, FR-023; project-format.md, sections 5 and 6): the settings of each level
   as its files hold them. What everybody gets is in the .adp of the level's folder, which is committed with the
   project: the notes on its canvas. What a person set for themselves is in the .user.adp beside it, which git
   ignores: how the level shows, whether the files git ignores show, and the places that person gave its elements.

   A note that is added, changed or removed is a command: it is carried out as one change to the .adp and can be taken
   back. What a person set for themselves is written and is no command, as in any backend. */
import { Refused } from '../../../storage/backend';
import type { Call } from '../../common/core';
import { flowsAfter } from '../../common/flows';
import { boxOf, changeOf, colourOf, FIRST_COLOUR, textOf } from '../../common/notes';
import { settingsPath, userSettingsPath } from '../../../disk/errors';
import { readUserSettings, USER_HEADER, writeUserSettings } from '../../../disk/settings';
import {
  isFlow,
  isNote,
  isPlace,
  type CanvasLine,
  type NoteLine,
  type UserSettings,
  type View,
} from '../../../platform/adp-file';
import { Levels, ViewMode } from '../../../storage/gen/adp/storage/v1/levels_pb';
import { newShortGuid } from '../../../storage/ids';
import { wrapsFolder } from '../../../storage/rules';
import { bytesAt, sheetOf, untouched, written, type Sheet } from '../hierarchy';
import type { DiskProject } from '../project';
import { leadsToOwn, readOnly, readThrough, type Node } from '../nodes';
import * as text from '../text';
import type { Step } from '../write';
import { carryOut, inTurn } from './history';
import type { Opened } from './opened';
import { accountOf, type Workspace } from './shared';
import { nodeOf } from './node-of';
import { present } from '../../../platform/present';

/* the .user.adp of a level as it is on disk, or as one that is not there yet starts */
interface Own {
  path: string;
  bytes: Uint8Array | null;
  settings: UserSettings;
}
async function ownOf(disk: DiskProject, node: Node): Promise<Own> {
  const path = userSettingsPath(node.path);
  untouched(disk, path);
  const bytes = await bytesAt(disk, path);
  if (!bytes) {
    return { path, bytes, settings: { header: [USER_HEADER], canvas: [] } };
  }
  const read = readUserSettings(Buffer.from(bytes).toString('utf8'));
  if ('error' in read) {
    throw new Refused('disabled', `${path} cannot be read. ${read.error}`);
  }
  return { path, bytes, settings: read.settings };
}
/* the step that writes a .user.adp, where what it holds is another than it held; one that would hold nothing is not
   made */
function ownWritten(own: Own): Step[] {
  const { settings } = own;
  const now = writeUserSettings(settings);
  if (!own.bytes) {
    return settings.view || settings.showAllFiles !== undefined || settings.canvas.length
      ? [{ do: 'write', path: own.path, bytes: text.fresh(now), base: null }]
      : [];
  }
  const bytes = text.saved(own.bytes, now);
  return Buffer.compare(bytes, own.bytes) === 0
    ? []
    : [{ do: 'write', path: own.path, bytes, base: text.versionOf(own.bytes) }];
}
/* a level that has settings of its own: the project, or a folder that is an element */
function withSettings(node: Node): Node {
  if (node.parent && !node.found.folder) {
    throw new Refused('invalid', `${node.found.name} is a file, and has no settings of its own.`);
  }
  return node;
}
/* refused where the canvas of a level is in files that are only read: of a link that follows a branch or a tag, and of
   what it brings */
function canvasOwn(disk: DiskProject, node: Node): void {
  const link = readThrough(node.via) ?? (disk.isLink(node) && !leadsToOwn(node) ? node : undefined);
  if (link) {
    throw readOnly(link);
  }
}
/* An element that wraps the folder of its document (a .NET solution or project, a Node.js project) shows that folder's
   files under it where nobody said how it shows, as the pages draw it (modeOf of the IDE's model). A linked repository,
   and what is read through one, starts as Logical Structure all the same. */
const showsFiles = (disk: DiskProject, node: Node): boolean =>
  !!node.found.folder && !node.via && !disk.isLink(node) && wrapsFolder(disk.kind(node)?.storedFiles ?? []);
/* How a level shows by what everybody gets, by what it wraps, and by what the levels above it show as. Without what it
   wraps, a person who chose Logical Structure for a .NET project below a level that shows so kept nothing, and it
   went on showing its files. */
function shownWithoutOwn(shared: View | undefined, node: Node, disk: DiskProject): View {
  if (shared) {
    return shared;
  }
  if (showsFiles(disk, node)) {
    return 'files';
  }
  for (let above = node.parent; above; above = above.parent) {
    const view = above.held?.user?.view ?? above.held?.settings.view ?? (showsFiles(disk, above) ? 'files' : undefined);
    if (view) {
      return view;
    }
  }
  return 'logical';
}

/* Has the workspace's server answer the calls of Levels: the levels of a project and how each is shown. */
export function serveLevels(workspace: Workspace): void {
  const { server } = workspace;
  const opened = (request: { projectId: string }, call: Call): Promise<Opened> =>
    workspace.opened.of(call, request.projectId);

  server.on(
    Levels.method.read,
    async (request, call) => {
      const { disk, revisions } = await opened(request, call);
      await disk.levelsRead();
      return { revision: revisions.levels, levels: disk.levels() };
    },
    true,
  );

  /* What a person sets for themselves on a level: worked out from its .user.adp as it is, written, and told to every
     window. It is no command, and nothing is written where nothing is another. */
  const own =
    <Request extends { projectId: string; itemId: string }>(
      set: (settings: UserSettings, request: Request, node: Node, disk: DiskProject) => Promise<string> | string,
    ) =>
    async (request: Request, call: Call): Promise<{ message: string }> => {
      const project = await opened(request, call);
      return inTurn(project, async () => {
        const { disk } = project;
        await disk.ready();
        const node = withSettings(await nodeOf(disk, request.itemId));
        /* a level a link brings keeps what a person set for it where it is read from; the link itself keeps it
           beside its own file, in the project */
        const link = readThrough(node.via);
        if (link) {
          throw readOnly(link);
        }
        const kept = await ownOf(disk, node);
        const message = await set(kept.settings, request, node, disk);
        const steps = ownWritten(kept);
        if (steps.length) {
          const done = await project.changes.carryOut('', steps);
          await project.changes.forget(done);
          await workspace.opened.changed(disk.id, done.touched, call);
        }
        return { message };
      });
    };

  /* how a level and everything under it shows; a level that shows as it would without it keeps no setting of its
     own */
  server.on(
    Levels.method.setView,
    own(async (settings, request, node, disk) => {
      if (request.view !== ViewMode.LOGICAL && request.view !== ViewMode.FILES) {
        throw new Refused('invalid', 'A level shows as Logical Structure or as File System.');
      }
      const view: View = request.view === ViewMode.FILES ? 'files' : 'logical';
      /* a link shows as the folder it leads to says */
      const shared = disk.isLink(node) ? node.held?.settings.view : (await sheetOf(disk, node)).settings.view;
      if (view === shownWithoutOwn(shared, node, disk)) {
        delete settings.view;
      } else {
        settings.view = view;
      }
      return `${node.found.name} now shows as ${view === 'files' ? 'File System' : 'Logical Structure'}. Saved in its .user.adp`;
    }),
  );
  server.on(
    Levels.method.setShowAll,
    own((settings, request) => {
      settings.showAllFiles = request.showAll;
      return '';
    }),
  );
  /* the places a person gave the elements of a level; whole numbers, as a file keeps them */
  server.on(
    Levels.method.setLayout,
    own((settings, request) => {
      settings.canvas = request.places.map(place => ({
        place: place.itemId,
        x: Math.round(place.x),
        y: Math.round(place.y),
      }));
      return '';
    }),
  );
  server.on(
    Levels.method.resetLayout,
    own(settings => {
      settings.canvas = [];
      return '';
    }),
  );

  /* A change to the notes of a level: worked out from its .adp as it is, carried out as one change, and kept for
     Undo. Nothing is carried out where nothing is another. */
  const noted =
    <Request extends { projectId: string; itemId: string }, Answer>(
      change: (
        sheet: Sheet,
        request: Request,
        call: Call,
        disk: DiskProject,
      ) =>
        { label: string; answer: Answer; steps?: Step[] } | Promise<{ label: string; answer: Answer; steps?: Step[] }>,
    ) =>
    async (request: Request, call: Call): Promise<Answer> => {
      const project = await opened(request, call);
      return inTurn(project, async () => {
        const { disk } = project;
        await disk.ready();
        const node = await nodeOf(disk, request.itemId);
        if (node.found.folder) {
          untouched(disk, settingsPath(node.path));
        }
        if (!disk.isLevel(node)) {
          throw new Refused('invalid', `${node.found.name} has no canvas.`);
        }
        /* the canvas of what a link brings is in the files it is read from */
        canvasOwn(disk, node);
        const sheet = await sheetOf(disk, node);
        const { label, answer, steps: beside = [] } = await change(sheet, request, call, disk);
        const steps = [...written(sheet), ...beside];
        if (steps.length) {
          await carryOut(workspace, project, call, label, steps);
        }
        return answer;
      });
    };
  /* the places a person gave the elements become the ones everybody gets: the place lines of the .adp take them, where
     they are, and the .user.adp keeps none; one change, kept for Undo, which brings the person's own places back */
  server.on(Levels.method.shareLayout, async (request, call) => {
    const project = await opened(request, call);
    return inTurn(project, async () => {
      const { disk } = project;
      await disk.ready();
      const node = withSettings(await nodeOf(disk, request.itemId));
      if (node.found.folder) {
        untouched(disk, settingsPath(node.path));
      }
      canvasOwn(disk, node);
      const kept = await ownOf(disk, node);
      const places = kept.settings.canvas;
      if (!places.length) {
        return { message: '' };
      }
      const sheet = await sheetOf(disk, node);
      const by = new Map(places.map(place => [place.place, place]));
      const canvas = sheet.settings.canvas.filter(line => !isPlace(line) || by.has(line.place));
      for (const line of canvas) {
        if (isPlace(line)) {
          const place = present(by.get(line.place), 'by.get(line.place)');
          [line.x, line.y] = [place.x, place.y];
          by.delete(line.place);
        }
      }
      sheet.settings.canvas = [...canvas, ...[...by.values()].map(place => ({ ...place }))];
      kept.settings.canvas = [];
      const steps = [...written(sheet), ...ownWritten(kept)];
      const name = node.found.name;
      await carryOut(workspace, project, call, `Share the layout of ${name}`, steps);
      return { message: `The layout of ${name} is now the shared one, saved in its .adp` };
    });
  });

  /* an arrow between two elements of a level is a line of its .adp: the lines of the other arrows stay where they are,
     and a new one goes last */
  server.on(Levels.method.setFlow, async (request, call) => {
    const project = await opened(request, call);
    return inTurn(project, async () => {
      const { disk } = project;
      await disk.ready();
      const node = await nodeOf(disk, request.itemId);
      if (node.found.folder) {
        untouched(disk, settingsPath(node.path));
      }
      if (!disk.isLevel(node)) {
        throw new Refused('invalid', `${node.found.name} has no canvas.`);
      }
      canvasOwn(disk, node);
      const sheet = await sheetOf(disk, node);
      const children = sheet.settings.children.map(entry => entry.id);
      const names = new Map<string, string>();
      for (const id of [request.fromWas, request.toWas, request.fromId, request.toId]) {
        if (id && children.includes(id) && !names.has(id)) {
          names.set(id, (await nodeOf(disk, id)).found.name);
        }
      }
      const lines = sheet.settings.canvas;
      const after = flowsAfter(
        lines.filter(isFlow).map(line => [line.from, line.to] as const),
        children,
        request,
        id => names.get(id) ?? id,
      );
      if (!after) {
        return { message: '' };
      }
      const next: CanvasLine[] = after.flows.map(([from, to]) => ({ from, to }));
      const canvas = lines.flatMap((line): CanvasLine[] => (isFlow(line) ? next.splice(0, 1) : [line]));
      sheet.settings.canvas = [...canvas, ...next];
      const steps = written(sheet);
      if (steps.length) {
        await carryOut(workspace, project, call, after.label, steps);
      }
      return { message: after.message };
    });
  });

  const noteOf = (sheet: Sheet, id: string): NoteLine => {
    const note = sheet.settings.canvas.filter(isNote).find(line => line.note === id);
    if (!note) {
      throw new Refused('gone', 'That note is no longer there.');
    }
    return note;
  };

  /* The child of a level that a note shows in the place of its card: one of the level's own elements, of a kind that
     can show as a note, which is not shown as one already. */
  async function shownOf(disk: DiskProject, sheet: Sheet, id: string, note?: string): Promise<Node> {
    const child = (await nodeOf(disk, id).catch(() => null)) as Node | null;
    if (!child || child.parent !== sheet.node) {
      throw new Refused('invalid', `${sheet.node.found.name} holds no item ${id} to show as a note.`);
    }
    if (!disk.kind(child)?.notes || child.found.folder) {
      throw new Refused('invalid', `${child.found.name} cannot show as a note: only a Markdown document can.`);
    }
    if (sheet.settings.canvas.some(line => isNote(line) && line.of === id && line.note !== note)) {
      throw new Refused('invalid', `${child.found.name} shows as a note already.`);
    }
    return child;
  }
  /* the text of the file of an element that shows as a note, and the step that writes another one; none where the
     text is the same */
  async function fileText(disk: DiskProject, child: Node): Promise<{ text: string; write: (now: string) => Step[] }> {
    untouched(disk, child.path);
    const bytes = await bytesAt(disk, child.path);
    if (!bytes) {
      throw new Refused('gone', `${child.path} is no longer there.`);
    }
    const kept = text.read(bytes, child.path);
    if ('notText' in kept) {
      throw new Refused('disabled', `${child.path} cannot be read. ${kept.notText}`);
    }
    return {
      text: kept.text,
      write: now =>
        now === kept.text
          ? []
          : [{ do: 'write', path: child.path, bytes: text.saved(bytes, now, child.path), base: text.versionOf(bytes) }],
    };
  }

  /* who adds a note and when is said here, not by the page; a note of an element shows it in the place of its card,
     where its card was, and keeps no text: its text is the element's file */
  server.on(
    Levels.method.addNote,
    noted(async (sheet, request, call, disk) => {
      const { x, y, width, height } = boxOf(request.box);
      const asked = request.noteId;
      const free =
        /^[A-Za-z0-9_-]{1,30}$/.test(asked) &&
        !sheet.settings.canvas.some(line => 'note' in line && line.note === asked);
      const shown = request.of ? await shownOf(disk, sheet, request.of) : null;
      if (shown && request.text) {
        throw new Refused('invalid', `The text of ${shown.found.name} is its own file.`);
      }
      const note: NoteLine = {
        note: free ? asked : newShortGuid(),
        ...(shown ? { of: shown.id } : {}),
        by: accountOf(workspace, call).name,
        at: new Date(workspace.clock.now()).toISOString(),
        colour: colourOf(request.colour || FIRST_COLOUR),
        box: { x, y, width, height },
        text: shown ? '' : textOf(request.text),
      };
      sheet.settings.canvas.push(note);
      return {
        label: shown ? `Show ${shown.found.name} as a note` : `Add a note to ${sheet.node.found.name}`,
        answer: { noteId: note.note, message: '' },
      };
    }),
  );
  /* the text of a note of an element is written to the element's file, in the same change as the rest */
  server.on(
    Levels.method.changeNote,
    noted(async (sheet, request, _call, disk) => {
      const note = noteOf(sheet, request.noteId);
      const box = request.box ? boxOf(request.box, note.box) : undefined;
      const colour = request.colour === undefined ? undefined : colourOf(request.colour);
      const words = request.text === undefined ? undefined : textOf(request.text);
      const shown = note.of ? await shownOf(disk, sheet, note.of, note.note) : null;
      const file = shown && words !== undefined ? await fileText(disk, shown) : null;
      const what = changeOf(file ? { ...note, text: file.text } : note, box, colour, words);
      if (what) {
        if (box) {
          note.box = { x: box.x, y: box.y, width: box.width, height: box.height };
        }
        if (colour !== undefined) {
          note.colour = colour;
        }
        if (words !== undefined && !shown) {
          note.text = words;
        }
      }
      const steps = file && words !== undefined ? file.write(words) : [];
      return {
        label: shown ? `${what || 'Edit'} ${shown.found.name}` : `${what} a note on ${sheet.node.found.name}`,
        answer: { message: '' },
        steps,
      };
    }),
  );
  /* a note of an element that is taken away shows the element's card again, where the note was */
  server.on(
    Levels.method.removeNote,
    noted((sheet, request) => {
      const note = noteOf(sheet, request.noteId);
      sheet.settings.canvas = sheet.settings.canvas.filter(line => line !== note);
      if (!note.of) {
        return { label: `Delete a note from ${sheet.node.found.name}`, answer: { message: 'Note deleted' } };
      }
      const place = sheet.settings.canvas.find(line => isPlace(line) && line.place === note.of);
      if (place && isPlace(place)) {
        [place.x, place.y] = [note.box.x, note.box.y];
      } else {
        sheet.settings.canvas.push({ place: note.of, x: note.box.x, y: note.box.y });
      }
      const name = sheet.settings.children.find(entry => entry.id === note.of)?.name ?? 'The document';
      return { label: `Show ${name} as a card`, answer: { message: '' } };
    }),
  );
}
