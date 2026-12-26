/* A host who shares a part of an example and a guest who opens its link, for the tests of what a collaboration shares
   (spec 102): the host is a page of the program on a clone of the example, the guest the backend of the shared view. */
import type { AnyHosting } from '../client/hostings';
import assert from 'node:assert/strict';
import { after } from 'node:test';
import type { SharedPage } from '../../../../../core/client/contract/page-reach';
import { ScopeGuestBackend } from '../../../../../core/service/backends/guest/scope';
import { Storage, type Item, type ProjectStorage } from '../../../../../core/storage';
import { GuestCollaboration } from '../../../../../core/storage/collaborate/guest/guest-collaboration';
import { linkOf } from '../../../../../core/storage/collaborate/link';
import { Hostings } from '../client/hostings';
import { sharedFormOf } from '../service/forms';
import { guestServer, realOpened, realUntil as until, Room } from '../../../../../../test/support/for-tools';

export type Real = Awaited<ReturnType<typeof realOpened>>;
export const closing: Array<() => Promise<unknown>> = [];
after(async () => {
  for (const close of closing) {
    await close();
  }
});

/** What the page of the host hands a collaboration (src/core/client/common/ide/shared-page.ts), on its stores. */
export function pageOn(project: ProjectStorage, room: Room, drawn: string[] = []): SharedPage {
  const { content, solution } = project;
  return {
    doc: item => content.doc(item),
    write: async (item, doc) => {
      await content.settled(item);
      await content.write(item, doc, undefined, true);
    },
    text: item => {
      const text = content.text(item);
      return text !== undefined && content.held(item)?.notText ? null : text;
    },
    writeText: async (item, text) => {
      await content.settled(item);
      await content.write(item, text, undefined, true);
    },
    now: item => solution.byId(item.id),
    byId: id => solution.byId(id),
    onArrive: listener => content.onArrive(listener),
    redraw: () => undefined,
    wire: () => room.join(),
    sharedView: () => 'https://example.test/collaborate/',
    children: (item, holder) => {
      if (!solution.held(item, holder)) {
        void solution.expand(item, holder);
      }
      return item.children;
    },
    release: holder => {
      solution.release(holder);
    },
    canvas: () => ({ places: [], flows: [], notes: [] }),
    writeCanvas: (level, _before, now) => {
      drawn.push(`${level.kind} ${now.notes.map(note => note.text).join()}`);
      return Promise.resolve();
    },
    file: (owner, path) => {
      const read = content.file(owner, path, true);
      return (
        read && {
          text: read.text,
          version: read.version,
          notText: read.notText,
          writable: read.editable && !read.readOnly,
        }
      );
    },
    ignored: (owner, paths) => content.ignored(owner, paths),
    fileNow: (owner, path) => content.again(owner, { owner, path }),
    saveFile: (owner, path, text, version) => content.save(owner, text, version, { owner, path }),
    onChanged: listener => solution.onArrived(listener),
    callForGuest: (item, tool, name, args) => project.tools.callForGuest(item.id, name, args, tool),
    bytes: (item, path) => content.beside(item, path),
  };
}

/* what shared gives */
export type SharedMade = Promise<{
  real: Real;
  hosting: AnyHosting;
  hostings: Hostings;
  project: ProjectStorage;
  guest: ScopeGuestBackend;
  item: (name: string) => Promise<Item>;
  text: (of: Item, is: (now: string) => boolean) => Promise<string>;
  onDisk: (file: string, is: (now: string) => boolean) => Promise<void>;
  refused: string[];
  ana: GuestCollaboration;
  drawn: string[];
}>;

/** A host who shares an item of an example, and Ana, who opens its link. */
export async function shared(example: string, path: string, before?: (real: Real) => Promise<void>): SharedMade {
  const real = await realOpened(example);
  await before?.(real);
  const root = path ? await real.item(path) : real.project.solution.root;
  const room = new Room();
  /* the canvases a guest changed, each as the kind of its level and the notes on it */
  const drawn: string[] = [];
  const hostings = new Hostings(pageOn(real.project, room, drawn));
  const { link, hosting } = await hostings.start(root, { name: 'Dana', access: 'edit' });
  const parts = linkOf(new URL(link).hash);
  assert.ok(!('wrong' in parts));
  const worker = await guestServer();
  closing.push(() => hostings.stopAll(), worker.close);
  let backend: ScopeGuestBackend | undefined;
  const refused: string[] = [];
  const ana = new GuestCollaboration(room.join(), parts.host, sharedFormOf, {
    items: items => {
      if (backend) {
        backend.items(items);
        return;
      }
      backend = new ScopeGuestBackend(
        items,
        {
          changed: (now, label, doc, from) => {
            ana.changed(now, label, doc, from);
          },
          undo: (redo, doc) => {
            ana.undo(redo, doc);
          },
          ask: (name, args, doc) => ana.ask(name, args, doc),
        },
        worker.server,
      );
    },
    drawing: (drawing, identity, form) => backend?.shown(drawing, identity, form),
    refused: (_code, message) => void refused.push(message),
  });
  ana.join(parts.link, 'Ana');
  await until('The welcome', () => !!backend);
  const guest = backend as unknown as ScopeGuestBackend;
  const storage = new Storage(guest);
  await Promise.all([storage.catalogue.load(), storage.identity.load(), storage.projects.load()]);
  const project = await storage.open(guest.projectId);
  const holder = {};
  /* an item as Ana sees it, by its name, once it is there */
  const item = async (name: string): Promise<Item> => {
    let found: Item | undefined;
    await until(`${name} at the guest`, async () => {
      for (const one of project.solution.all()) {
        if (one.children && !project.solution.held(one, holder)) {
          await project.solution.expand(one, holder);
        }
      }
      found = [...project.solution.all()].find(one => one.name === name);
      return !!found && guest.opens(found.id);
    });
    return found as unknown as Item;
  };
  const text = async (of: Item, is: (now: string) => boolean): Promise<string> => {
    await until(`The text of ${of.name} at the guest`, () => is(project.content.text(of) ?? ''));
    return project.content.text(of) ?? '';
  };
  /* what is on the host's disk, once it is so */
  const onDisk = (file: string, is: (now: string) => boolean): Promise<void> =>
    until(`${file} on disk`, async () => is(await real.onDisk(file)));
  return { real, hosting, hostings, project, guest, item, text, onDisk, refused, ana, drawn };
}
