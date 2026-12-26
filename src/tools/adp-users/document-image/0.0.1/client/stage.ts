/* The stage an image is worked with on: a canvas of Fabric.js over the room, which shows the document as it is handed one
   (show) and tells what a person did on it. What is selected is moved, scaled and turned by Fabric's own handles; the
   other gestures are taken here before Fabric hears of them: moving and zooming the view as on every canvas, drawing
   something, and drawing the box to crop to. */
import {
  addsToSelection,
  GESTURES,
  menuAfterPress,
  moveButton,
  SELECT,
  still,
  wheelTurn,
  zoomedAround,
  type PlaneView,
  type Point,
} from '../../../../../core/client/common/tool/kit';
import type { Fabric } from '../../../../libraries/library-image/0.0.1/client/public';
import type { Box, Mark, MarkKind } from '../document';
import {
  coloursOf,
  colourPicture,
  HANDLES,
  NEAR,
  objectOf,
  pictureOf,
  placePicture,
  type Drawable,
  type DrawnMark,
} from './drawn';
import {
  arrowBetween,
  lettersFor,
  LINE_HEIGHT,
  lineFor,
  penThrough,
  shownBox,
  turnedSize,
  type Size,
} from './operations';

export const CROP = 'crop';
export const LEAST = 0.02;
export const MOST = 40;
/* the room left around the picture where all of it is shown, in pixels of the screen */
const AROUND = 28;

type Changed = Partial<Omit<Mark, 'id' | 'kind'>>;
type Drawn = Omit<Mark, 'id'>;
/* what the stage tells */
export interface StageSays {
  picked: (ids: readonly string[]) => void;
  /* what is selected was moved, scaled or turned */
  changed: (marks: ReadonlyArray<readonly [id: string, to: Changed]>) => void;
  /* something was drawn */
  drew: (mark: Drawn) => void;
  cropped: (box: Box) => void;
  /* a text was typed: one that is there already, by its id */
  wrote: (id: string, to: Changed & { text: string }) => void;
  viewed: (view: PlaneView) => void;
  /* where the pointer is on the picture */
  pointed: (at: Point | null) => void;
  /* a gesture ended */
  ended: () => void;
}
/* what is shown */
export interface Scene {
  readonly doc: Drawable;
  /* the picture file, where the page has it, and whether the stage draws it: the page itself shows one that moves */
  readonly picture?: HTMLImageElement | undefined;
  readonly draws: boolean;
  /* how large the picture is before it is turned */
  readonly size: Size;
  readonly selected: readonly string[];
  readonly way: string;
  readonly locked: boolean;
  /* the colour something new is drawn in */
  readonly colour: string;
}

/* The canvas of an image tool: the picture, its marks, and the view of them. */
export class Stage {
  readonly canvas: Fabric.Canvas;
  view: PlaneView = { k: 1, x: 0, y: 0 };
  /* the person moved the view: it is no longer fitted to the room */
  private kept = false;
  private scene: Scene | undefined;
  private picture: { of: HTMLImageElement; colours: string; object: Fabric.FabricImage } | undefined;
  private readonly marks = new Map<string, { as: string; object: Fabric.FabricObject }>();
  /* true while the stage itself selects, or takes away and adds what is drawn: Fabric's events then say nothing */
  private quiet = false;
  /* something is being dragged by Fabric, or drawn: what reaches the document meanwhile is shown once it ends */
  private held = false;
  private gesture: (() => void) | undefined;
  private box: Box | undefined;
  /* the text that is new and not in the document yet */
  private fresh: Fabric.Textbox | undefined;
  private space = false;
  private readonly leave = new AbortController();

  constructor(
    private readonly F: typeof Fabric,
    private readonly room: HTMLElement,
    element: HTMLCanvasElement,
    private readonly says: StageSays,
  ) {
    this.canvas = new F.Canvas(element, {
      width: room.clientWidth,
      height: room.clientHeight,
      preserveObjectStacking: true,
      controlsAboveOverlay: true,
      stopContextMenu: false,
      fireRightClick: false,
      fireMiddleClick: false,
      targetFindTolerance: NEAR,
      renderOnAddRemove: false,
    });
    this.listen();
  }

  /** Whether the person moved or zoomed the view, so that it is kept as it is. */
  readonly isKept = (): boolean => this.kept;
  /** Whether something is being dragged, drawn or typed. */
  busy(): boolean {
    return this.held || !!this.writing();
  }
  dispose(): void {
    /* a text that is typed in is kept */
    this.stopWriting();
    this.leave.abort();
    this.gesture?.();
    this.quiet = true;
    void this.canvas.dispose();
  }

  /* ---- what is shown ---- */

  /** Shows the document as it is now, with what is selected of it. */
  show(scene: Scene): void {
    const before = this.scene;
    this.scene = scene;
    if (this.held) {
      return;
    }
    const selecting = scene.way === SELECT && !scene.locked;
    this.canvas.selection = scene.way === SELECT;
    this.canvas.skipTargetFind = scene.way !== SELECT;
    this.canvas.defaultCursor = scene.way === SELECT ? 'default' : 'crosshair';
    this.quiet = true;
    this.showPicture(scene);
    this.showMarks(scene, selecting);
    this.quiet = false;
    this.clip(scene);
    if (!before || (!this.kept && this.turnedNow(before) !== this.turnedNow(scene))) {
      this.fit();
    }
    this.canvas.requestRenderAll();
  }
  /** What it shows, once it was handed something. */
  shown(): Scene | undefined {
    return this.scene;
  }
  /** Draws everything anew, as where a change was refused. */
  again(): void {
    for (const drawn of this.marks.values()) {
      drawn.as = '';
    }
    if (this.scene) {
      this.show(this.scene);
    }
  }
  private turnedNow(scene: Scene): string {
    return JSON.stringify([this.whole(scene), scene.way === CROP ? null : scene.doc.crop]);
  }
  private whole(scene: Scene): Size {
    return turnedSize(scene.size, scene.doc.turn);
  }
  /** What shows of the picture: all of it while it is cropped. */
  shownOf(scene: Scene): Box {
    return shownBox(scene.way === CROP ? {} : (scene.doc as { crop?: Box }), this.whole(scene));
  }

  private showPicture({ doc, picture, draws }: Scene): void {
    if (this.picture && (!draws || this.picture.of !== picture)) {
      this.canvas.remove(this.picture.object);
      this.picture = undefined;
    }
    if (!picture || !draws) {
      return;
    }
    const colours = coloursOf(doc);
    if (!this.picture) {
      this.picture = { of: picture, colours, object: pictureOf(this.F, picture, doc) };
      this.canvas.insertAt(0, this.picture.object);
      return;
    }
    if (this.picture.colours !== colours) {
      this.picture.colours = colours;
      colourPicture(this.F, this.picture.object, doc);
    }
    placePicture(this.picture.object, doc);
  }

  private showMarks(scene: Scene, selecting: boolean): void {
    const { doc, selected } = scene;
    const writing = this.writing();
    if (!writing) {
      /* what is selected together is placed from the middle of the selection: let go of, each is where it is */
      this.canvas.discardActiveObject();
    }
    const there = new Set(doc.marks.map(mark => mark.id));
    for (const [id, { object }] of this.marks) {
      if (!there.has(id)) {
        this.canvas.remove(object);
        this.marks.delete(id);
      }
    }
    for (const mark of doc.marks) {
      const as = JSON.stringify(mark);
      const drawn = this.marks.get(mark.id);
      if (drawn && (drawn.as === as || drawn.object === writing)) {
        continue;
      }
      if (drawn) {
        this.canvas.remove(drawn.object);
      }
      const object = objectOf(this.F, mark);
      if (object instanceof this.F.Textbox) {
        object.hiddenTextareaContainer = this.room;
      }
      this.canvas.add(object);
      this.marks.set(mark.id, { as, object });
    }
    const first = this.picture ? 1 : 0;
    for (const [at, mark] of doc.marks.entries()) {
      const object = this.marks.get(mark.id)?.object;
      if (object) {
        if (this.canvas.item(first + at) !== object) {
          this.canvas.moveObjectTo(object, first + at);
        }
        object.set({
          selectable: true,
          evented: true,
          hasControls: selecting,
          hoverCursor: selecting ? 'move' : 'default',
        });
        object.set({ lockMovementX: !selecting, lockMovementY: !selecting });
        if (object instanceof this.F.Textbox) {
          object.editable = !scene.locked;
        }
      }
    }
    if (writing) {
      return;
    }
    const objects = selected.flatMap(id => this.marks.get(id)?.object ?? []);
    if (objects.length === 1) {
      this.canvas.setActiveObject(objects[0]);
    } else if (objects.length) {
      this.canvas.setActiveObject(
        new this.F.ActiveSelection(objects, {
          ...HANDLES,
          canvas: this.canvas,
          lockScalingFlip: true,
          hasControls: selecting,
        }),
      );
    }
  }

  private clip(scene: Scene): void {
    const { crop } = scene.doc;
    this.canvas.clipPath =
      crop && scene.way !== CROP
        ? new this.F.Rect({
            left: crop.x + crop.width / 2,
            top: crop.y + crop.height / 2,
            originX: 'center',
            originY: 'center',
            width: crop.width,
            height: crop.height,
            strokeWidth: 0,
          })
        : undefined;
  }

  /* ---- the view ---- */

  setView(view: PlaneView, kept = true): void {
    this.kept = kept;
    this.view = view;
    this.canvas.setViewportTransform([view.k, 0, 0, view.k, view.x, view.y]);
    this.canvas.requestRenderAll();
    this.says.viewed(view);
  }
  /** Shows all of the picture, no larger than it is. */
  fit(): void {
    if (!this.scene) {
      return;
    }
    const box = this.shownOf(this.scene);
    const { clientWidth: wide, clientHeight: high } = this.room;
    const k = Math.max(
      LEAST,
      Math.min(1, Math.max(1, wide - 2 * AROUND) / box.width, Math.max(1, high - 2 * AROUND) / box.height),
    );
    this.setView({ k, x: (wide - box.width * k) / 2 - box.x * k, y: (high - box.height * k) / 2 - box.y * k }, false);
  }
  zoomBy(factor: number, at?: Point): void {
    const around = at ?? { x: this.room.clientWidth / 2, y: this.room.clientHeight / 2 };
    this.setView(zoomedAround(this.view, factor, around.x, around.y, { least: LEAST, most: MOST }));
  }
  private resized(): void {
    this.canvas.setDimensions({ width: this.room.clientWidth, height: this.room.clientHeight });
    if (this.kept) {
      this.canvas.requestRenderAll();
    } else {
      this.fit();
    }
  }

  /** Where a place of the window is on the picture. */
  at({ clientX, clientY }: { clientX: number; clientY: number }): Point {
    const room = this.room.getBoundingClientRect();
    return {
      x: (clientX - room.left - this.view.x) / this.view.k,
      y: (clientY - room.top - this.view.y) / this.view.k,
    };
  }
  /** What is drawn at a place of the window, by its id: one of what is selected where the pointer is in its frame. */
  under(event: MouseEvent): string | undefined {
    const { target, currentTarget } = this.canvas.findTarget(event) as {
      target?: Fabric.FabricObject;
      currentTarget?: Fabric.FabricObject;
    };
    return this.idOf(currentTarget) ?? this.idOf(target) ?? (target ? this.scene?.selected[0] : undefined);
  }
  private idOf(object: Fabric.FabricObject | undefined): string | undefined {
    return object && [...this.marks].find(([, drawn]) => drawn.object === object)?.[0];
  }
  /** The room something that is drawn takes on the picture, turned as it is. */
  frameOf(id: string): Box | undefined {
    const box = this.marks.get(id)?.object.getBoundingRect();
    return box && { x: box.left, y: box.top, width: box.width, height: box.height };
  }

  /* ---- what a person does ---- */

  private listen(): void {
    const { signal } = this.leave;
    const { canvas, room } = this;
    room.addEventListener(
      'pointerdown',
      event => {
        this.pressed(event);
      },
      { capture: true, signal },
    );
    room.addEventListener(
      'pointermove',
      event => {
        this.says.pointed(this.at(event));
      },
      { signal },
    );
    room.addEventListener(
      'pointerleave',
      () => {
        this.says.pointed(null);
      },
      { signal },
    );
    room.addEventListener(
      'wheel',
      event => {
        event.preventDefault();
        event.stopPropagation();
        const turn = wheelTurn(event);
        if (turn.does === 'move') {
          this.setView({ ...this.view, x: this.view.x + turn.dx, y: this.view.y + turn.dy });
        } else {
          const box = room.getBoundingClientRect();
          this.zoomBy(turn.factor, { x: event.clientX - box.left, y: event.clientY - box.top });
        }
      },
      { capture: true, passive: false, signal },
    );
    const spaced = (event: KeyboardEvent): void => {
      if (event.code === 'Space') {
        const typing = event.target instanceof HTMLElement && !!event.target.closest('input, textarea, select, button');
        this.space = event.type === 'keydown' && !typing;
      }
    };
    window.addEventListener('keydown', spaced, { capture: true, signal });
    window.addEventListener('keyup', spaced, { capture: true, signal });
    const watching = new ResizeObserver(() => {
      this.resized();
    });
    watching.observe(room);
    signal.addEventListener('abort', () => {
      watching.disconnect();
    });

    const selected = (): void => {
      const together = canvas.getActiveObject();
      if (together instanceof this.F.ActiveSelection) {
        together.set({ ...HANDLES, lockScalingFlip: true });
      }
      if (!this.quiet) {
        const ids = canvas.getActiveObjects().flatMap(object => this.idOf(object) ?? []);
        this.says.picked((this.scene?.doc.marks ?? []).flatMap(({ id }) => (ids.includes(id) ? [id] : [])));
      }
    };
    canvas.on('selection:created', selected);
    canvas.on('selection:updated', selected);
    canvas.on('selection:cleared', selected);
    const dragging = (): void => {
      this.held = true;
    };
    canvas.on('object:moving', dragging);
    canvas.on('object:scaling', dragging);
    canvas.on('object:rotating', dragging);
    canvas.on('object:resizing', dragging);
    canvas.on('object:modified', ({ target, transform }) => {
      /* a text that was typed in says so too, without having been moved: written hears of that */
      if (transform) {
        this.modified(target);
      }
    });
    canvas.on('mouse:up', () => {
      if (this.held && !this.gesture) {
        this.held = false;
        this.says.ended();
        /* where nothing was changed in the end, what reached the document meanwhile is shown now */
        queueMicrotask(() => {
          if (this.scene && !this.leave.signal.aborted) {
            this.show(this.scene);
          }
        });
      }
    });
    canvas.on('text:editing:exited', ({ target }) => {
      this.written(target as Fabric.Textbox);
    });
    canvas.on('text:editing:entered', ({ target }) => {
      fromItsCorner(target as Fabric.Textbox);
    });
    canvas.on('after:render', ({ ctx }) => {
      this.shade(ctx);
    });
  }

  /* what was moved, scaled or turned, each as it is now */
  private modified(target: Fabric.FabricObject): void {
    const objects = target instanceof this.F.ActiveSelection ? target.getObjects() : [target];
    const changed = objects.flatMap(object => {
      const id = this.idOf(object);
      const mark = this.scene?.doc.marks.find(one => one.id === id);
      return id && mark ? [[id, this.nowOf(object, mark)] as const] : [];
    });
    if (changed.length) {
      this.says.changed(changed);
    }
  }
  private nowOf(object: Fabric.FabricObject, mark: DrawnMark): Changed {
    const now = this.F.util.qrDecompose(object.calcTransformMatrix());
    const [across, down] = [Math.abs(now.scaleX), Math.abs(now.scaleY)];
    const placed = { x: now.translateX, y: now.translateY, angle: now.angle };
    if (object instanceof this.F.Textbox) {
      return { ...placed, width: object.width * across, height: object.height * down, size: object.fontSize * down };
    }
    return { ...placed, width: mark.width * across, height: mark.height * down };
  }

  /* a press that is no selecting, moving or scaling: Fabric does not hear of it */
  private pressed(event: PointerEvent): void {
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
  /** Gives up what is being drawn; answers whether something was. */
  giveUp(): boolean {
    const { gesture } = this;
    gesture?.();
    return !!gesture;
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
  private shade(ctx: CanvasRenderingContext2D): void {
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

  /* ---- texts ---- */

  /** The text that is typed in, if any. */
  writing(): Fabric.Textbox | undefined {
    const active = this.canvas.getActiveObject();
    return active instanceof this.F.Textbox && active.isEditing ? active : undefined;
  }
  stopWriting(): void {
    this.writing()?.exitEditing();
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
  private written(text: Fabric.Textbox): void {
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

/* a text that is typed in grows from its top left, rather than from its middle */
function fromItsCorner(text: Fabric.Textbox): void {
  const { x, y } = text.getPointByOrigin('left', 'top');
  text.set({ originX: 'left', originY: 'top', left: x, top: y });
  text.setCoords();
}

/* the box between two places; with Shift held as wide as it is high */
function between(from: Point, to: Point, even: boolean): Box {
  let [dx, dy] = [to.x - from.x, to.y - from.y];
  if (even) {
    const side = Math.max(Math.abs(dx), Math.abs(dy));
    [dx, dy] = [Math.sign(dx || 1) * side, Math.sign(dy || 1) * side];
  }
  return {
    x: Math.min(from.x, from.x + dx),
    y: Math.min(from.y, from.y + dy),
    width: Math.abs(dx),
    height: Math.abs(dy),
  };
}
/* an eighth of a turn, which an arrow points along with Shift held */
const EIGHTH = Math.PI / 4;
function drawnBy(scene: Scene, from: Point, to: Point, places: readonly Point[], even: boolean): Drawn {
  const line = lineFor(turnedSize(scene.size, scene.doc.turn));
  const looks = { colour: scene.colour, line };
  if (scene.way === 'pen') {
    return { ...looks, kind: 'pen', ...penThrough(places.length > 1 ? places : [from, to]) };
  }
  if (scene.way === 'arrow') {
    const length = Math.hypot(to.x - from.x, to.y - from.y);
    const angle = Math.atan2(to.y - from.y, to.x - from.x);
    const way = even ? Math.round(angle / EIGHTH) * EIGHTH : angle;
    const end = { x: from.x + Math.cos(way) * length, y: from.y + Math.sin(way) * length };
    return { ...looks, kind: 'arrow', ...arrowBetween(from, end) };
  }
  const box = between(from, to, even);
  return {
    ...looks,
    kind: scene.way as MarkKind,
    x: box.x + box.width / 2,
    y: box.y + box.height / 2,
    width: Math.max(1, box.width),
    height: Math.max(1, box.height),
  };
}
