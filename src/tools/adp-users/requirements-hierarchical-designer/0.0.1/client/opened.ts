/* The Hierarchical Requirement Designer as the document area shows it: the hierarchy surface of the standalone IDE
   (client/surface/), drawn from the Markdown file of an item and the registration beside it, as that designer keeps
   them (format/). A gesture of the surface is an operation of the designer's definition; it is applied to the texts
   here, and what it changed is saved as one command: the file, the registration, or both. Nothing is kept anywhere
   else, so what the standalone IDE wrote opens here as it is, and the other way round. */
import { h, type ComponentChildren, type VNode } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import {
  type PropSheet,
  draw,
  slug,
  type Item,
  type MenuEntry,
  type Presence,
  type Tool,
  type ToolHost,
} from '../../../../../core/client/common/tool/kit';
import { useLinkedKeys } from '../../../../ide/ide-links/0.0.1/client/public';
import { ORIGIN } from '../format/body';
import { surfaceOfTexts, type SurfaceModel, type SurfaceNode } from '../format/model';
import { apply } from '../format/operations';
import type { Applied } from '../format/members-of';
import { registrationPath } from '../format/registration';
import { kind } from '../tool';
import type { RequirementsDocument } from '../document';
import type { SurfaceExtras } from './surface/extras';
import type { HierarchySurfaceChord, HierarchySurfaceProps } from './surface/surface';

/* the texts a designer shows: the file's, and the registration's where there is one */
interface Shown {
  body: string;
  registration: string | undefined;
}

/* what the page hands the designer of one item */
export interface RequirementsPage {
  host: ToolHost;
  item: Item;
  /* the text of the file, and of the registration beside it, where it has one */
  body: string;
  registration: string | undefined;
  /* the name of the file, which a new registration names */
  bodyName: string;
  /* why the document cannot be changed, or nothing */
  locked: string | null;
  /* saves what a gesture changed, as one command; answers why it was not saved, or nothing */
  save: (applied: Applied, from: Shown) => Promise<string>;
}

/* the name the file of an item has in its folder */
const fileOf = (item: Item): string => item.file ?? slug(item.name) + kind.stored;

/* the node each item has selected, kept while the page shows so that a draw of the same item keeps it */
const selections = new Map<string, string>();

/* the last write of each item, which the next one waits for: a gesture made while one is being written is written on
   the versions that writing leaves */
const writing = new Map<string, Promise<unknown>>();
/* the items whose registration is waited for */
const awaited = new Set<string>();

async function saved(host: ToolHost, item: Item, applied: Applied, from: Shown, path: string): Promise<string> {
  const owner = item.parent;
  try {
    if (applied.registration === undefined) {
      if (applied.body === undefined) {
        return '';
      }
      /* the file alone is written as every text document is, so that a collaboration keeps what others changed */
      const written = await host.shell.editSeveral(() => [{ item, doc: applied.body, from: from.body }], applied.label);
      return written ? '' : 'It was not written.';
    }
    if (!owner) {
      return 'The settings of the designer are kept in a file beside it, which has no folder here.';
    }
    const file = host.hierarchy.file(owner, path, true);
    const beside = { owner, path, text: applied.registration, version: file && !file.notText ? file.version : '' };
    const own =
      applied.body === undefined
        ? []
        : [{ item, text: applied.body, version: host.hierarchy.held(item)?.version ?? '' }];
    await host.hierarchy.saveFiles([...own, beside], applied.label);
    return '';
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

/* the tool, drawn with the components of its template (opened.tsx), which hands them in */
export const viewWith =
  ({ Designer }: { Designer: (props: RequirementsPage) => VNode }): Tool =>
  (area, item, host) => {
    const doc = host.hierarchy.doc<RequirementsDocument>(item);
    if (doc === undefined) {
      host.shell.waiting(area, item);
      return;
    }
    const bodyName = fileOf(item);
    const path = registrationPath(bodyName);
    const file = item.parent ? host.hierarchy.file(item.parent, path, true) : undefined;
    if (item.parent && file === undefined) {
      host.shell.waiting(area, item);
      /* the registration is on its way: the view is drawn again once it is here, or is known not to be there */
      if (!awaited.has(item.id)) {
        const owner = item.parent;
        const stop = host.hierarchy.onArrive(() => {
          if (host.hierarchy.file(owner, path, true) === undefined) {
            return;
          }
          stop();
          awaited.delete(item.id);
          host.shell.redraw();
        });
        awaited.add(item.id);
      }
      return;
    }
    const save = (applied: Applied, from: Shown): Promise<string> => {
      const before = writing.get(item.id) ?? Promise.resolve();
      const done = before.then(() => saved(host, item, applied, from, path));
      writing.set(item.id, done);
      host.hierarchy.onItsWay(done);
      void done.then(() => {
        if (writing.get(item.id) === done) {
          writing.delete(item.id);
        }
      });
      return done;
    };
    draw(
      area,
      h(Designer, {
        key: item.id,
        host,
        item,
        body: typeof doc === 'string' ? doc : '',
        registration: file && !file.notText ? file.text : undefined,
        bodyName,
        locked: host.hierarchy.lockedWhy(item) ?? host.hierarchy.unwritable(item),
        save,
      }),
    );
  };

/* the operation a key on a selected node asks for, as the standalone IDE's context actions have them: Ctrl+Enter adds
   below it, and Ctrl+Shift+Enter a requirement in an item */
const shortcutOf = (node: SurfaceNode | undefined, chord: HierarchySurfaceChord): string | undefined =>
  chord.key !== 'Enter' || !node
    ? undefined
    : chord.shift
      ? node.role === 'level'
        ? 'addRequirement'
        : undefined
      : node.role === 'level'
        ? 'addItemBelow'
        : 'addRequirementBelow';

/* what Designer is drawn with (useDesigner) */
export interface DrawnDesigner {
  model: SurfaceModel;
  onGesture: (operation: string, targetId: string, params: Readonly<Record<string, string>>) => unknown;
  onShortcut: (nodeId: string, chord: HierarchySurfaceChord) => Promise<string>;
  selected: string;
  onSelectNode: (id: string) => void;
  pending: number;
  shared: Presence | null;
  follow: (id: string | null) => void;
  extras: SurfaceExtras;
  onMenu: (event: MouseEvent) => void;
}

/* what the designer of an item shows and does, for its template */
export function useDesigner(
  page: RequirementsPage,
  LinkMark: (props: { go: (from: HTMLElement) => void }) => VNode,
): DrawnDesigner {
  const { host, item, locked, bodyName, save } = page;
  /* what a gesture made of the texts, shown until the page hands them back: the page draws at once, and a gesture made
     meanwhile is made on it */
  const [ahead, setAhead] = useState<Shown | null>(null);
  const [pending, setPending] = useState(0);
  const cause = useRef('open');
  const handed = useRef<Shown>({ body: page.body, registration: page.registration });
  if (handed.current.body !== page.body || handed.current.registration !== page.registration) {
    /* the page has other texts: this designer's own where it wrote them, and somebody else's otherwise */
    const own = ahead !== null && ahead.body === page.body && ahead.registration === page.registration;
    cause.current = own || pending > 0 ? 'edit' : 'outside';
    handed.current = { body: page.body, registration: page.registration };
  }
  const settled = ahead !== null && ahead.body === page.body && ahead.registration === page.registration;
  useEffect(() => {
    if (settled && pending === 0) {
      setAhead(null);
    }
  }, [settled, pending]);
  const shown: Shown = ahead && pending > 0 ? ahead : handed.current;
  const now = useRef(shown);
  now.current = shown;

  const model: SurfaceModel = useMemo(() => {
    const read = surfaceOfTexts(shown.body, shown.registration, bodyName, cause.current);
    return locked && !read.readOnlyReason ? { ...read, readOnlyReason: locked } : read;
  }, [shown.body, shown.registration, bodyName, locked]);

  const onGesture: HierarchySurfaceProps['onGesture'] = async (operation, targetId, params) => {
    if (locked) {
      return locked;
    }
    const from = now.current;
    const applied = apply({ ...from, bodyName }, operation, targetId, params);
    if (applied.refusal) {
      host.problems.failed(item, applied.refusal);
      return applied.refusal;
    }
    if (applied.body === undefined && applied.registration === undefined) {
      return '';
    }
    const next: Shown = { body: applied.body ?? from.body, registration: applied.registration ?? from.registration };
    now.current = next;
    cause.current = 'edit';
    setAhead(next);
    setPending(count => count + 1);
    const refused = await save(applied, from);
    setPending(count => count - 1);
    if (refused) {
      setAhead(null);
      host.problems.failed(item, `${applied.label} was not saved: ${refused}`);
    }
    return refused;
  };
  const nodeOf = (id: string): SurfaceNode | undefined => model.nodes.find(node => node.id === id);
  const onShortcut = (nodeId: string, chord: HierarchySurfaceChord): Promise<string> => {
    const operation = shortcutOf(nodeOf(nodeId), chord);
    return operation ? Promise.resolve(onGesture(operation, nodeId, {})).then(String) : Promise.resolve('');
  };

  const [selected, setSelected] = useState(selections.get(item.id) ?? '');
  const onSelectNode = (id: string): void => {
    selections.set(item.id, id);
    setSelected(id);
  };
  /* the entry that is selected shows in the Properties, as the selected element of every tool does */
  const inspected = useRef<PropSheet | null>(null);
  useEffect(() => {
    const node = selected ? nodeOf(selected) : undefined;
    const sheet = node && host.hierarchy.selected() === item ? sheetOf(node, item) : null;
    if (sheet) {
      host.properties.inspect(sheet);
    } else {
      host.properties.uninspect(inspected.current);
    }
    inspected.current = sheet;
  }, [selected, model]);
  useEffect(
    () => () => {
      host.properties.uninspect(inspected.current);
    },
    [],
  );

  /* the collaboration on the document, where the page offers one: who else is here, and what each has selected */
  const [, again] = useState(0);
  useEffect(
    () =>
      host.collaboration.watch(item, () => {
        again(times => times + 1);
      }),
    [host, item],
  );
  const shared: Presence | null = host.collaboration.presence(item);
  useEffect(() => {
    if (shared) {
      host.collaboration.report(item, { selection: selected ? [selected] : [] });
    }
  }, [shared !== null, selected]);
  const follow = (id: string | null): void => {
    host.collaboration.follow(item, id);
  };

  /* the entries that are linked with items of other documents carry the link's icon after their title */
  const linked = useLinkedKeys(host, item);
  const extras: SurfaceExtras = {
    mark: (node): ComponentChildren =>
      node.link && linked.has(node.link)
        ? h(LinkMark, {
            go: from => {
              host.links.go(item, node.link, from);
            },
          })
        : null,
    held: node => {
      const who = shared?.others.find(other => !other.away && other.selection.includes(node.id));
      return who ? `var(--${who.colour})` : undefined;
    },
  };

  /* the menu of a box, by the right button: what its keys do, Link, and Collaborate */
  const onMenu = (event: MouseEvent): void => {
    const box = event.target instanceof Element ? event.target.closest('.hs-box[data-node-id]') : null;
    const node = box ? nodeOf(box.getAttribute('data-node-id') ?? '') : undefined;
    const typing = event.target instanceof HTMLElement && ['INPUT', 'TEXTAREA'].includes(event.target.tagName);
    if (typing) {
      return;
    }
    event.preventDefault();
    const entries: MenuEntry[] = [];
    if (node) {
      onSelectNode(node.id);
      const numbered = node.id === node.number;
      const why = locked ?? (numbered ? null : 'It has no number of its own yet.');
      const does = (label: string, operation: string): MenuEntry => ({
        label,
        disabled: why ?? undefined,
        action: () => void onGesture(operation, node.id, {}),
      });
      if (node.role === 'level') {
        entries.push(does('New Item Below', 'addItemBelow'), does('New Requirement', 'addRequirement'));
      } else {
        entries.push(does('New Requirement Below', 'addRequirementBelow'));
      }
      entries.push(does('Delete', 'deleteEntry'));
      const link = host.links.entry(item, node.link || `@${node.id}`, why);
      if (link) {
        entries.push('-', link);
      }
    }
    const offer = host.collaboration.offer(item);
    if (offer) {
      entries.push(...(entries.length ? (['-'] as const) : []), offer);
    }
    if (entries.length) {
      host.shell.menu(entries, event.clientX, event.clientY);
    }
  };

  return { model, onGesture, onShortcut, selected, onSelectNode, pending, shared, follow, extras, onMenu };
}

/* what the Properties say of an entry: what its box shows, by name */
function sheetOf(node: SurfaceNode, item: Item): PropSheet {
  const of = (label: string): string => node.labels.find(one => one.label === label)?.values.join(', ') ?? '';
  const requirement = node.role !== 'level';
  return {
    icon: 'reqtree',
    title: node.title || node.number,
    subtitle: requirement ? 'Requirement' : 'Item',
    groups: [
      [
        requirement ? 'Requirement' : 'Item',
        [
          ['Number', node.number],
          ['Title', node.title],
          ['Tags', of('tags')],
          ...(requirement
            ? ([
                ['Category', of('category')],
                ['State', of('state')],
              ] as Array<[string, string]>)
            : []),
          ['In', item.name],
        ],
      ],
    ],
  };
}

/* the designer the file names on its first line, as the catalogue of the standalone IDE knows it */
export { ORIGIN };
