/* The animations of a scene: the moment that shows, its keys and playing them. */
import { useEffect } from 'preact/hooks';
import { type Adapter, type Clip, type Section, keepMoment } from '../adapters/adapter';
import type { SceneLooks } from './scene-shared';
import { type Presence, pickedOf } from '../../../../../../core/client/portal/tool/kit';
import type { SceneState } from './scene-state';

/** What the rest of it takes of this. */
export interface SceneClips {
  readonly section: Section | undefined;
  readonly clips: readonly Clip[];
  readonly play: () => void;
  readonly keyed: SceneLooks['keyed'];
  readonly seek: (seconds: number) => void;
  readonly shared: Presence | null;
  readonly others: Map<string, Array<{ name: string; colour: string }>>;
}

/** The animations of a scene: the moment that shows, its keys and playing them. */
export function useSceneClips<P>(
  adapter: Adapter<P>,
  {
    viewport,
    built,
    timed,
    put,
    setTimed,
    host,
    item,
    sections,
    chosen,
    setSays,
    ids,
    parsed,
    locked,
    change,
    now,
  }: SceneState<P>,
): SceneClips {
  /* playing: the viewport calls before each frame it draws */
  useEffect(() => {
    const view = viewport.current;
    const playing = built.current?.playing;
    if (!view || !playing || !timed.playing) {
      return undefined;
    }
    const clip = playing.clips.find(one => one.id === timed.clip);
    if (!clip || clip.seconds <= 0) {
      return undefined;
    }
    let at = timed.seconds >= clip.seconds ? 0 : timed.seconds;
    let told = 0;
    view.play(passed => {
      at = (at + passed) % clip.seconds;
      put(clip.id, at);
      told += passed;
      if (told > 0.1) {
        told = 0;
        setTimed(was => (was.playing ? { ...was, seconds: at } : was));
      }
    });
    return () => {
      view.play(null);
    };
  }, [timed.playing, timed.clip]);
  const shared = host.collaboration.presence(item);
  const others = new Map<string, Array<{ name: string; colour: string }>>();
  for (const who of shared?.others ?? []) {
    for (const key of who.selection) {
      others.set(key, [...(others.get(key) ?? []), { name: who.name, colour: who.colour }]);
    }
  }
  const section = sections.find(one => one.id === chosen) ?? sections[0];
  const clips = built.current?.playing?.clips ?? [];
  /* a moment a clip can be stopped at: within it, and on a step where the format counts time in steps */
  const stopAt = (clip: Clip, seconds: number): number => {
    const stepped = clip.step ? Math.round(seconds / clip.step) * clip.step : seconds;
    return Math.max(0, Math.min(clip.seconds, Math.round(stepped * 1e6) / 1e6));
  };
  const seek = (seconds: number): void => {
    const clip = clips.find(one => one.id === timed.clip);
    if (clip) {
      const at = stopAt(clip, seconds);
      setSays('');
      put(clip.id, at);
      /* what is selected is marked where it is now */
      viewport.current?.changed();
      setTimed({ clip: clip.id, seconds: at, playing: false });
    }
  };
  /* the Properties read the moment that shows: it is kept for them, and they are drawn again once it stands still */
  keepMoment(item.id, { clip: timed.clip, seconds: timed.seconds });
  useEffect(() => {
    if (!timed.playing && ids.length) {
      host.shell.redraw({ view: false, sheet: true });
    }
  }, [timed.seconds, timed.playing, timed.clip]);
  const moment = { clip: timed.clip, seconds: timed.seconds };
  const keysAt = adapter.keys && ids.length ? adapter.keys.at(parsed, ids, moment) : [];
  const near = (one: number, other: number): boolean => Math.abs(one - other) < 1e-4;
  const keyed: SceneLooks['keyed'] = adapter.keys
    ? {
        at: keysAt,
        here: keysAt.some(at => near(at, timed.seconds)),
        takes: !locked && ids.length > 0 && adapter.keys.takes(parsed, ids, moment),
        toggle: () => {
          const keys = adapter.keys;
          if (keys) {
            const has = keysAt.some(at => near(at, timed.seconds));
            change((was, named) => (has ? keys.remove : keys.set)(was, named.all(ids), moment), pickedOf(ids));
          }
        },
        go: by => {
          const next =
            by > 0
              ? keysAt.find(at => at > timed.seconds + 1e-4)
              : [...keysAt].reverse().find(at => at < timed.seconds - 1e-4);
          if (next !== undefined) {
            seek(next);
          }
        },
      }
    : null;
  const play = (): void => {
    const clip = clips.find(one => one.id === timed.clip);
    if (timed.playing && clip) {
      /* it stops at a moment it can be stopped at */
      const at = stopAt(clip, now.current.timed.seconds);
      put(clip.id, at);
      /* what is selected is marked where it is now */
      viewport.current?.changed();
      setTimed({ clip: clip.id, seconds: at, playing: false });
    } else {
      setTimed(was => ({ ...was, playing: !was.playing }));
    }
  };
  return { section, clips, play, keyed, seek, shared, others };
}
