/* Shows the picture and its marks on the stage, and how far it is zoomed. */
import type { Fabric } from '../../../../../libraries/library-image/0.0.1/client/public';
import { type PlaneView, type Point, SELECT, zoomedAround } from '../../../../../../core/client/portal/tool/kit';
import { AROUND, CROP, type Changed, LEAST, MOST, type Scene, type StageSays } from '../stage';
import type { Box } from '../../document';
import { type DrawnMark, HANDLES, NEAR, colourPicture, coloursOf, objectOf, pictureOf, placePicture } from '../drawn';
import { type Size, shownBox, turnedSize } from '../../format/operations';
import { nth } from '../../../../../../core/platform/present';

/** Shows the picture and its marks on the stage, and how far it is zoomed. */
export abstract class StageView {
  protected abstract listen(): void;
  readonly canvas: Fabric.Canvas;
  view: PlaneView = { k: 1, x: 0, y: 0 };
  /* the person moved the view: it is no longer fitted to the room */
  private kept = false;
  protected scene: Scene | undefined;
  private picture: { of: HTMLImageElement; colours: string; object: Fabric.FabricImage } | undefined;
  protected readonly marks = new Map<string, { as: string; object: Fabric.FabricObject }>();
  /* true while the stage itself selects, or takes away and adds what is drawn: Fabric's events then say nothing */
  protected quiet = false;
  /* something is being dragged by Fabric, or drawn: what reaches the document meanwhile is shown once it ends */
  protected held = false;
  protected gesture: (() => void) | undefined;
  protected box: Box | undefined;
  /* the text that is new and not in the document yet */
  protected fresh: Fabric.Textbox | undefined;
  protected space = false;
  protected readonly leave = new AbortController();
  protected readonly F: typeof Fabric;
  protected readonly room: HTMLElement;
  protected readonly says: StageSays;
  constructor(F: typeof Fabric, room: HTMLElement, element: HTMLCanvasElement, says: StageSays) {
    this.F = F;
    this.room = room;
    this.says = says;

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
  protected whole(scene: Scene): Size {
    return turnedSize(scene.size, scene.doc.turn);
  }
  /** What shows of the picture: all of it while it is cropped. */
  shownOf(scene: Scene): Box {
    return shownBox(scene.way === CROP ? {} : scene.doc, this.whole(scene));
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
      this.canvas.setActiveObject(nth(objects, 0));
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
    if (!crop || scene.way === CROP) {
      delete this.canvas.clipPath;
      return;
    }
    this.canvas.clipPath = new this.F.Rect({
      left: crop.x + crop.width / 2,
      top: crop.y + crop.height / 2,
      originX: 'center',
      originY: 'center',
      width: crop.width,
      height: crop.height,
      strokeWidth: 0,
    });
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
  protected resized(): void {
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
  protected idOf(object: Fabric.FabricObject | undefined): string | undefined {
    return object && [...this.marks].find(([, drawn]) => drawn.object === object)?.[0];
  }
  /** The room something that is drawn takes on the picture, turned as it is. */
  frameOf(id: string): Box | undefined {
    const box = this.marks.get(id)?.object.getBoundingRect();
    return box && { x: box.left, y: box.top, width: box.width, height: box.height };
  }
  /* what was moved, scaled or turned, each as it is now */
  protected modified(target: Fabric.FabricObject): void {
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
  /* ---- texts ---- */

  /** The text that is typed in, if any. */
  writing(): Fabric.Textbox | undefined {
    const active = this.canvas.getActiveObject();
    return active instanceof this.F.Textbox && active.isEditing ? active : undefined;
  }
  stopWriting(): void {
    this.writing()?.exitEditing();
  }
}
