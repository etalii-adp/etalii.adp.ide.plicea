/* Letting a graph move: the wishes pull on the values, the party that is worst off is heard, and decisions give way.
   It is what one page shows and never a change of the document, so that Undo and a collaboration know nothing of it;
   what it came to is written only where a person asks for that. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { DeepReadonly } from '../../../../../core/client/portal/tool/kit';
import type { TensionDocument } from '../document';
import { type Moving, letGo, moved, settled } from '../format/tension';

/** The movement of a graph on a page. */
export interface Movement {
  /* where it is now; nothing while the graph is as the document has it */
  readonly now: Moving | null;
  readonly running: boolean;
  /* lets it move, or holds it where it is */
  readonly toggle: () => void;
  /* back to what the document says */
  readonly back: () => void;
  /* a value that a person holds somewhere meanwhile, or lets go of */
  readonly hold: (value: string | null, at?: number) => void;
}

/* what a document says of its values, to see which of them somebody set meanwhile */
const said = (doc: DeepReadonly<TensionDocument>): Map<string, string> =>
  new Map(doc.values.map(value => [value.id, `${value.at} ${!!value.decided}`]));

/* takes over what was changed in the document while it moved: what a person set holds, and what was added is there */
function takeOver(moving: Moving, doc: DeepReadonly<TensionDocument>, was: ReadonlyMap<string, string>): void {
  const settledAt = settled(doc);
  const now = said(doc);
  for (const value of doc.values) {
    if (!moving.at.has(value.id) || was.get(value.id) !== now.get(value.id)) {
      moving.at.set(value.id, settledAt.get(value.id) ?? value.at);
      moving.load.delete(value.id);
      if (value.decided) {
        moving.decided.add(value.id);
      } else {
        moving.decided.delete(value.id);
      }
    }
  }
}

/* the longest moment that is worked out at once, so that a page that was in the background does not leap */
const LONGEST = 0.05;

/** What a page keeps of the movement of its graph. */
export function useMovement(doc: DeepReadonly<TensionDocument> | null): Movement {
  const [running, setRunning] = useState(false);
  const [, again] = useState(0);
  const moving = useRef<Moving | null>(null);
  const held = useRef<string | null>(null);
  const drawn = useRef(doc);
  const was = useRef(doc ? said(doc) : new Map<string, string>());
  if (drawn.current !== doc && doc) {
    if (moving.current) {
      takeOver(moving.current, doc, was.current);
    }
    was.current = said(doc);
  }
  drawn.current = doc;
  useEffect(() => {
    if (!running) {
      return undefined;
    }
    let last = performance.now();
    let frame = 0;
    const step = (time: number): void => {
      const seconds = Math.min(LONGEST, (time - last) / 1000);
      last = time;
      if (moving.current && drawn.current) {
        moved(drawn.current, moving.current, seconds, held.current ?? undefined);
        again(count => count + 1);
      }
      frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
    };
  }, [running]);
  return {
    now: moving.current,
    running,
    toggle: () => {
      if (!moving.current && doc) {
        moving.current = letGo(doc);
      }
      setRunning(!running);
    },
    back: () => {
      moving.current = null;
      setRunning(false);
      again(count => count + 1);
    },
    hold: (value, at) => {
      held.current = value;
      if (value !== null && at !== undefined) {
        moving.current?.at.set(value, at);
      }
    },
  };
}
