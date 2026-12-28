/* Draws, moves and writes on the stage with the mouse. */
import {
  GESTURES,
  type Point,
  SELECT,
  addsToSelection,
  menuAfterPress,
  moveButton,
  still,
} from '../../../../../../core/client/portal/tool/kit';
import { CROP, type Scene, between, drawnBy } from '../stage';
import type { Fabric } from '../../../../../libraries/library-image/0.0.1/client/public';
import { objectOf } from '../drawn';
import { LINE_HEIGHT, lettersFor } from '../../format/operations';
import { StageView } from './stage-view';

/** Draws, moves and writes on the stage with the mouse. */
export abstract class StageDrawing extends StageView {
  /* a press that is no selecting, moving or scaling: Fabric does not hear of it */
  protected pressed(event: PointerEvent): void {
    const { scene, canvas } = this;
    if (!scene || !(event.target instanceof HTMLCanvasElement)) {
      return;
    }
    canvas.selectionKey =
      GESTURES.adds === 'shift'
        ? 'shiftKey'
        : GESTURES.adds === 'ctrl'
          ? ['ctrlKey', 'metaKey']
          : ['shiftKey', 'ctrlKey', 'metaKey'];
    const moves =
      event.button === moveButton() ||
      (event.button === 0 &&
        (this.space ||
          (scene.way === SELECT &&
            GESTURES.leftDrag !== 'frame' &&
            !addsToSelection(event) &&
            !canvas.findTarget(event).target)));
    if (!moves && (event.button !== 0 || scene.way === SELECT)) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    this.room.focus({ preventScroll: true });
    if (this.writing()) {
      this.stopWriting();
      return;
    }
    if (moves) {
      this.moveView(event);
    } else if (!scene.locked) {
      this.draws(event, scene);
    }
  }
  /* follows the pointer until it is let go */
  private track(event: PointerEvent, move: (at: PointerEvent) => void, done: (at: PointerEvent | null) => void): void {
    const { pointerId } = event;
    const stop = new AbortController();
    const { signal } = stop;
    this.held = true;
    const end = (at: PointerEvent | null): void => {
      stop.abort();
      this.gesture = undefined;
      this.held = false;
      done(at);
      this.says.ended();
    };
    this.gesture = () => {
      end(null);
    };
    window.addEventListener(
      'pointermove',
      at => {
        if (at.pointerId === pointerId) {
          move(at);
        }
      },
      { signal },
    );
    window.addEventListener(
      'pointerup',
      at => {
        if (at.pointerId === pointerId) {
          end(at);
        }
      },
      { signal },
    );
    window.addEventListener(
      'pointercancel',
      at => {
        if (at.pointerId === pointerId) {
          end(null);
        }
      },
      { signal },
    );
  }
  private moveView(event: PointerEvent): void {
    const menu = menuAfterPress(event);
    const from = { ...this.view };
    let moved = false;
    const cursor = this.room.style.cursor;
    this.track(
      event,
      at => {
        const [dx, dy] = [at.clientX - event.clientX, at.clientY - event.clientY];
        if (moved || !still(dx, dy)) {
          moved = true;
          this.room.classList.add('moving');
          this.setView({ ...from, x: from.x + dx, y: from.y + dy });
        }
      },
      () => {
        this.room.classList.remove('moving');
        this.room.style.cursor = cursor;
        if (!moved && event.button === 0 && this.scene?.way === SELECT) {
          this.says.picked([]);
        }
        menu(moved);
        if (this.scene) {
          this.show(this.scene);
        }
      },
    );
  }
  private draws(event: PointerEvent, scene: Scene): void {
    const from = this.at(event);
    if (scene.way === 'text') {
      this.canvas.skipTargetFind = false;
      const under = this.under(event);
      this.canvas.skipTargetFind = true;
      if (under && this.marks.get(under)?.object instanceof this.F.Textbox) {
        this.write(under);
      } else {
        this.writeNew(from, scene);
      }
      return;
    }
    const places: Point[] = [from];
    let last = event as { clientX: number; clientY: number };
    let to = from;
    let moved = false;
    let shown: Fabric.FabricObject | undefined;
    this.track(
      event,
      at => {
        moved ||= !still(at.clientX - event.clientX, at.clientY - event.clientY);
        to = this.at(at);
        if (Math.hypot(at.clientX - last.clientX, at.clientY - last.clientY) >= 2) {
          places.push(to);
          last = at;
        }
        if (scene.way === CROP) {
          this.box = moved ? between(from, to, at.shiftKey) : undefined;
        } else {
          const mark = moved ? drawnBy(scene, from, to, places, at.shiftKey) : undefined;
          if (shown) {
            this.canvas.remove(shown);
          }
          shown = mark && objectOf(this.F, { id: '', ...mark });
          if (shown) {
            this.canvas.add(shown);
          }
        }
        this.canvas.requestRenderAll();
      },
      at => {
        this.box = undefined;
        if (shown) {
          this.canvas.remove(shown);
        }
        const mark = at && moved ? drawnBy(scene, from, to, places, at.shiftKey) : undefined;
        if (at && moved && scene.way === CROP) {
          this.says.cropped(between(from, to, at.shiftKey));
        } else if (mark) {
          this.says.drew(mark);
        }
        if (this.scene) {
          this.show(this.scene);
        }
      },
    );
  }
  /* what is not in the box the picture is cropped to is darker while it is cropped */
  protected shade(ctx: CanvasRenderingContext2D): void {
    const { scene, view } = this;
    if (scene?.way !== CROP) {
      return;
    }
    const whole = this.shownOf(scene);
    const box = this.box ?? scene.doc.crop ?? whole;
    ctx.save();
    ctx.transform(view.k, 0, 0, view.k, view.x, view.y);
    ctx.beginPath();
    ctx.rect(whole.x, whole.y, whole.width, whole.height);
    ctx.rect(box.x, box.y, box.width, box.height);
    ctx.fillStyle = 'rgb(0 0 0 / 55%)';
    ctx.fill('evenodd');
    ctx.lineWidth = 1.5 / view.k;
    ctx.strokeStyle = '#fff';
    ctx.strokeRect(box.x, box.y, box.width, box.height);
    ctx.restore();
  }
  private writeNew(at: Point, scene: Scene): void {
    const size = lettersFor(this.whole(scene));
    const room = this.shownOf(scene);
    const width = Math.max(size * 4, Math.min(size * 14, room.x + room.width - at.x));
    const height = size * LINE_HEIGHT;
    const text = objectOf(this.F, {
      id: '',
      kind: 'text',
      x: at.x + width / 2,
      y: at.y,
      width,
      height,
      text: '',
      size,
      colour: scene.colour,
    }) as Fabric.Textbox;
    this.quiet = true;
    this.canvas.add(text);
    this.canvas.setActiveObject(text);
    this.fresh = text;
    text.hiddenTextareaContainer = this.room;
    text.enterEditing();
    this.quiet = false;
    this.canvas.requestRenderAll();
  }
  /** Types into a text that is there. */
  write(id: string): void {
    const text = this.marks.get(id)?.object;
    if (text instanceof this.F.Textbox && !this.scene?.locked) {
      this.canvas.setActiveObject(text);
      text.enterEditing();
      text.selectAll();
      this.canvas.requestRenderAll();
    }
  }
  protected written(text: Fabric.Textbox): void {
    const said = text.text.trimEnd();
    const fresh = this.fresh === text;
    const id = this.idOf(text);
    text.set({ text: said });
    if (fresh && said) {
      /* a new text is as wide as what it says, so that its frame is */
      text.set({ width: Math.ceil(text.calcTextWidth()) + 2 });
    }
    text.initDimensions();
    const { x, y } = text.getCenterPoint();
    const now = { x, y, width: text.width, height: text.height, text: said };
    if (fresh) {
      this.fresh = undefined;
      /* Fabric still says a thing or two of the text after this */
      queueMicrotask(() => {
        if (!this.leave.signal.aborted) {
          this.quiet = true;
          this.canvas.discardActiveObject();
          this.canvas.remove(text);
          this.quiet = false;
          this.canvas.requestRenderAll();
        }
      });
      if (said) {
        this.says.drew({
          kind: 'text',
          ...now,
          size: text.fontSize,
          colour: typeof text.fill === 'string' ? text.fill : '',
        });
      }
      return;
    }
    if (id) {
      /* what is told draws the text again, and Fabric still says a thing or two of the one that was typed in */
      queueMicrotask(() => {
        this.says.wrote(id, now);
      });
    }
  }
}
