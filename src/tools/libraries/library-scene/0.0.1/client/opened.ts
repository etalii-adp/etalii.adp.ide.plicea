/* What the page of a scene tool does (the template that draws it is opened.tsx): it reads the document with the adapter
   of its format (adapter.ts), builds what it draws in a viewport of three.js (viewport.ts) whenever the text changes,
   keeps what is selected, the way to work and the moment that shows, and makes every change through the adapter, as a
   change of the text of the file. Nothing of it knows USD or glTF. */
import type { VNode } from 'preact';
import {
  clamp,
  follow,
  idsOf,
  pickedOf,
  toggled,
  toolBy,
  type Tool,
  type ToolboxGroup,
} from '../../../../../core/client/portal/tool/kit';
import { momentOf, putIn, textIn, why, type Adapter, type Box } from './adapters/adapter';
import { useSceneState } from './opened/scene-state';
import { useSceneClips } from './opened/scene-clips';
import { lookName, type SceneLooks, type SceneShown } from './opened/scene-shared';
export { type Timed, type SceneLooks, type SceneShown } from './opened/scene-shared';

/* the ways to work, as the Toolbox offers them: what the handles of the viewport do to what is selected */
export const WAYS: readonly ToolboxGroup[] = [
  {
    title: 'Work',
    entries: [
      { id: 'select', label: 'Select', icon: 'cursor', key: 'V' },
      { id: 'move', label: 'Move', icon: 'move', key: 'G' },
      { id: 'turn', label: 'Turn', icon: 'turn-right', key: 'R' },
      { id: 'scale', label: 'Scale', icon: 'full-screen', key: 'S' },
    ],
  },
];
/* the one way of a format that is only looked at */
const LOOKS: readonly ToolboxGroup[] = [{ title: 'Work', entries: (WAYS[0]?.entries ?? []).slice(0, 1) }];

/** What the page of a scene tool holds and does: the document as its adapter reads it, the view, and what is selected. */
export function useScene<P>(props: SceneShown, adapter: Adapter<P>): SceneLooks {
  const sceneState = useSceneState(props, adapter);
  const {
    viewport,
    built,
    timed,
    put,
    setTimed,
    host,
    item,
    sections,
    setSays,
    ids,
    parsed,
    locked,
    unreadable,
    setChosen,
    openMenu,
    element,
    menuOf,
    note,
    lookThrough,
    through,
    says,
    wide,
    setWide,
  } = sceneState;
  const { section, clips, play, keyed, seek, shared, others } = useSceneClips(adapter, sceneState);
  return {
    word: adapter.word,
    unreadable,
    sections,
    section,
    choose: id => {
      setChosen(id);
      host.shell.look(lookName(item.id, 'tab'), id);
    },
    ids,
    rowPressed: (row, event) => {
      props.pick(event.ctrlKey || event.metaKey || event.shiftKey ? pickedOf(toggled(ids, row.key)) : row.key);
    },
    rowMenu: (row, event) => {
      event.preventDefault();
      openMenu(row.key, event.clientX, event.clientY);
    },
    room: room => {
      element.current = room;
    },
    keys: {
      commands: () => menuOf(ids),
      keys: event => {
        if (event.key === 'Escape' && ids.length) {
          props.pick('');
          return true;
        }
        if (event.key === 'f' && !event.ctrlKey && !event.metaKey && !event.altKey) {
          viewport.current?.frame(ids);
          return true;
        }
        const chosenWay = WAYS[0]?.entries.find(one => one.key?.toLowerCase() === event.key.toLowerCase());
        if (chosenWay && !locked && !event.ctrlKey && !event.metaKey && !event.altKey) {
          props.choose?.(chosenWay.id);
          return true;
        }
        if (event.key === ' ' && clips.length) {
          play();
          return true;
        }
        if (event.key === 'k' && keyed?.takes && !event.ctrlKey && !event.metaKey && !event.altKey) {
          keyed.toggle();
          return true;
        }
        return false;
      },
    },
    note,
    summary: adapter.summary(parsed),
    frame: () => {
      lookThrough('');
      viewport.current?.frame(ids);
    },
    cameras: [...(built.current?.cameras.keys() ?? [])].map(id => ({
      id,
      label: id.slice(id.lastIndexOf('/') + 1) || id,
    })),
    through,
    lookThrough,
    clips,
    timed,
    said:
      built.current?.playing?.said?.(timed.clip, timed.seconds) ??
      `${(Math.round(timed.seconds * 100) / 100).toFixed(2)} s`,
    caption: says || (built.current?.playing?.caption?.(timed.clip, timed.seconds) ?? ''),
    keyed,
    play,
    seek,
    clip: id => {
      setSays('');
      put(id, 0);
      viewport.current?.draw();
      setTimed({ clip: id, seconds: 0, playing: false });
    },
    shared,
    follow: id => {
      host.collaboration.follow(item, id);
    },
    others,
    wide,
    resize: event => {
      const from = wide;
      let next = from;
      follow(event, event.currentTarget as HTMLElement, {
        move: dx => {
          next = clamp(Math.round(from + dx), 160, 520);
          setWide(next);
        },
        up: () => {
          host.shell.look(lookName(item.id, 'wide'), next);
          viewport.current?.draw();
        },
      });
    },
  };
}

/** The tool of a format, drawn with the component of the template (opened.tsx), which hands it in. */
export const viewWith =
  ({ SceneView }: { SceneView: <P>(props: SceneShown & { adapter: Adapter<P> }) => VNode }) =>
  <P>(adapter: Adapter<P>): Tool =>
    toolBy(host =>
      host.shell.editor<Box>({
        text: !adapter.holds,
        ...(adapter.follow ? { follow: adapter.follow, asks: true } : {}),
        View: given => SceneView({ ...given, adapter }),
        empty: () => (adapter.holds ? adapter.holds.empty() : { text: adapter.empty() }),
        ways: adapter.viewOnly ? LOOKS : WAYS,
        offers: adapter.offers,
        search: `Search what a ${adapter.word} is made of`,
        add: (box, adding) => {
          try {
            const added = adapter.add(textIn(adapter, box), adding.entry, idsOf(adding.picked));
            putIn(adapter, box, added.text);
            return added.keys[0] ?? '';
          } catch (error) {
            host.problems.failed(adding.item, why(error));
            return adding.picked;
          }
        },
        selection: {
          all: box => adapter.all(adapter.read(textIn(adapter, box))),
          remove: (box, elements) => {
            try {
              putIn(adapter, box, adapter.remove(textIn(adapter, box), elements));
            } catch (error) {
              host.problems.failed(host.shell.document(), why(error));
            }
          },
        },
        sheet: (box, key, sheets) => {
          try {
            const held = textIn(adapter, box);
            return adapter.sheet(held, adapter.read(held), key, sheets, momentOf(sheets.item.id));
          } catch {
            return null;
          }
        },
      }),
    );
