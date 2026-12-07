/* Levels, as the program answers it (FR-017, FR-023; project-format.md, sections 5 and 6): the settings of each level
   as its files hold them. What everybody gets is in the .adp of the level's folder, which is committed with the
   project: the notes on its canvas. What a person set for themselves is in the .user.adp beside it, which git
   ignores: how the level shows, whether the files git ignores show, and the places that person gave its elements.

   A note that is added, changed or removed is a command: it is carried out as one change to the .adp and can be taken
   back. What a person set for themselves is written and is no command, as in any backend. */
import { Refused } from '../../../storage/backend';
import type { Call } from '../../backends/common/server/core';
import { flowsAfter } from '../../backends/common/server/flows';
import { boxOf, changeOf, colourOf, FIRST_COLOUR, textOf } from '../../backends/common/server/notes';
import { settingsPath, userSettingsPath } from '../../disk/errors';
import {
  isFlow,
  isNote,
  isPlace,
  readUserSettings,
  USER_HEADER,
  writeUserSettings,
  type CanvasLine,
  type NoteLine,
  type UserSettings,
  type View,
} from '../../disk/settings';
import { Levels, ViewMode } from '../../../storage/gen/adp/storage/v1/levels_pb';
import { newShortGuid } from '../../../storage/ids';
import { bytesAt, sheetOf, untouched, written, type Sheet } from '../hierarchy';
import { type DiskProject } from '../project';
import { readOnly, type Node } from '../nodes';
import * as text from '../text';
import type { Step } from '../write';
import { carryOut, inTurn } from './history';
import type { Opened } from './opened';
import { accountOf, type Workspace } from './shared';
import { nodeOf } from './solution';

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
  if (!bytes) return { path, bytes, settings: { header: [USER_HEADER], canvas: [] } };
  const read = readUserSettings(Buffer.from(bytes).toString('utf8'));
  if ('error' in read) throw new Refused('disabled', `${path} cannot be read. ${read.error}`);
  return { path, bytes, settings: read.settings };
}
/* the step that writes a .user.adp, where what it holds is another than it held; one that would hold nothing is not
   made */
function ownWritten(own: Own): Step[] {
  const { settings } = own;
  const now = writeUserSettings(settings);
  if (!own.bytes)
    return settings.view || settings.showAllFiles !== undefined || settings.canvas.length
      ? [{ do: 'write', path: own.path, bytes: text.fresh(now), base: null }]
      : [];
  const bytes = text.saved(own.bytes, now);
  return Buffer.compare(bytes, own.bytes) === 0
    ? []
    : [{ do: 'write', path: own.path, bytes, base: text.versionOf(own.bytes) }];
}
/* a level that has settings of its own: the project, or a folder that is an element */
function withSettings(node: Node): Node {
  if (node.parent && !node.found.folder)
    throw new Refused('invalid', `${node.found.name} is a file, and has no settings of its own.`);
  return node;
}
/* how a level shows by what everybody gets, and by what the levels above it show as */
function shownWithoutOwn(shared: View | undefined, node: Node): View {
  if (shared) return shared;
  for (let above = node.parent; above; above = above.parent) {
    const view = above.held?.user?.view ?? above.held?.settings.view;
    if (view) return view;
  }
  return 'logical';
}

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
        if (node.via) throw readOnly(node.via);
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
      if (request.view !== ViewMode.LOGICAL && request.view !== ViewMode.FILES)
        throw new Refused('invalid', 'A level shows as Logical Structure or as File System.');
      const view: View = request.view === ViewMode.FILES ? 'files' : 'logical';
      /* a link shows as the folder it leads to says */
      const shared = disk.isLink(node) ? node.held?.settings.view : (await sheetOf(disk, node)).settings.view;
      if (view === shownWithoutOwn(shared, node)) delete settings.view;
      else settings.view = view;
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
      change: (sheet: Sheet, request: Request, call: Call) => { label: string; answer: Answer },
    ) =>
    async (request: Request, call: Call): Promise<Answer> => {
      const project = await opened(request, call);
      return inTurn(project, async () => {
        const { disk } = project;
        await disk.ready();
        const node = await nodeOf(disk, request.itemId);
        if (node.found.folder) untouched(disk, settingsPath(node.path));
        if (!disk.isLevel(node)) throw new Refused('invalid', `${node.found.name} has no canvas.`);
        /* the canvas of what a link brings is in the files it is read from */
        if (node.via || disk.isLink(node)) throw readOnly(node.via ?? node);
        const sheet = await sheetOf(disk, node);
        const { label, answer } = change(sheet, request, call);
        const steps = written(sheet);
        if (steps.length) await carryOut(workspace, project, call, label, steps);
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
      if (node.found.folder) untouched(disk, settingsPath(node.path));
      if (node.via || disk.isLink(node)) throw readOnly(node.via ?? node);
      const kept = await ownOf(disk, node);
      const places = kept.settings.canvas;
      if (!places.length) return { message: '' };
      const sheet = await sheetOf(disk, node);
      const by = new Map(places.map(place => [place.place, place]));
      const canvas = sheet.settings.canvas.filter(line => !isPlace(line) || by.has(line.place));
      for (const line of canvas)
        if (isPlace(line)) {
          const place = by.get(line.place)!;
          [line.x, line.y] = [place.x, place.y];
          by.delete(line.place);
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
      if (node.found.folder) untouched(disk, settingsPath(node.path));
      if (!disk.isLevel(node)) throw new Refused('invalid', `${node.found.name} has no canvas.`);
      if (node.via || disk.isLink(node)) throw readOnly(node.via ?? node);
      const sheet = await sheetOf(disk, node);
      const children = sheet.settings.children.map(entry => entry.id);
      const names = new Map<string, string>();
      for (const id of [request.fromWas, request.toWas, request.fromId, request.toId])
        if (id && children.includes(id) && !names.has(id)) names.set(id, (await nodeOf(disk, id)).found.name);
      const lines = sheet.settings.canvas;
      const after = flowsAfter(
        lines.filter(isFlow).map(line => [line.from, line.to] as const),
        children,
        request,
        id => names.get(id) ?? id,
      );
      if (!after) return { message: '' };
      const next: CanvasLine[] = after.flows.map(([from, to]) => ({ from, to }));
      const canvas = lines.flatMap((line): CanvasLine[] => (isFlow(line) ? next.splice(0, 1) : [line]));
      sheet.settings.canvas = [...canvas, ...next];
      const steps = written(sheet);
      if (steps.length) await carryOut(workspace, project, call, after.label, steps);
      return { message: after.message };
    });
  });

  const noteOf = (sheet: Sheet, id: string): NoteLine => {
    const note = sheet.settings.canvas.filter(isNote).find(line => line.note === id);
    if (!note) throw new Refused('gone', 'That note is no longer there.');
    return note;
  };

  /* who adds a note and when is said here, not by the page */
  server.on(
    Levels.method.addNote,
    noted((sheet, request, call) => {
      const { x, y, width, height } = boxOf(request.box);
      const asked = request.noteId;
      const free =
        /^[A-Za-z0-9_-]{1,30}$/.test(asked) &&
        !sheet.settings.canvas.some(line => 'note' in line && line.note === asked);
      const note: NoteLine = {
        note: free ? asked : newShortGuid(),
        by: accountOf(workspace, call).name,
        at: new Date(workspace.clock.now()).toISOString(),
        colour: colourOf(request.colour || FIRST_COLOUR),
        box: { x, y, width, height },
        text: textOf(request.text),
      };
      sheet.settings.canvas.push(note);
      return { label: `Add a note to ${sheet.node.found.name}`, answer: { noteId: note.note, message: '' } };
    }),
  );
  server.on(
    Levels.method.changeNote,
    noted((sheet, request) => {
      const note = noteOf(sheet, request.noteId);
      const box = request.box ? boxOf(request.box, note.box) : undefined;
      const colour = request.colour === undefined ? undefined : colourOf(request.colour);
      const words = request.text === undefined ? undefined : textOf(request.text);
      const what = changeOf(note, box, colour, words);
      if (what) {
        if (box) note.box = { x: box.x, y: box.y, width: box.width, height: box.height };
        if (colour !== undefined) note.colour = colour;
        if (words !== undefined) note.text = words;
      }
      return { label: `${what} a note on ${sheet.node.found.name}`, answer: { message: '' } };
    }),
  );
  server.on(
    Levels.method.removeNote,
    noted((sheet, request) => {
      const note = noteOf(sheet, request.noteId);
      sheet.settings.canvas = sheet.settings.canvas.filter(line => line !== note);
      return { label: `Delete a note from ${sheet.node.found.name}`, answer: { message: 'Note deleted' } };
    }),
  );
}
