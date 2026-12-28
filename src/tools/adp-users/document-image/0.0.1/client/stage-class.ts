/* The stage an image is edited on: its layers, its handles and its tools. */
import type { Fabric } from '../../../../libraries/library-image/0.0.1/client/public';
import { wheelTurn } from '../../../../../core/client/portal/tool/kit';
import { fromItsCorner } from './stage';
import { HANDLES } from './drawn';
import { StageDrawing } from './stage/stage-drawing';

/* The canvas of an image tool: the picture, its marks, and the view of them. */
export class Stage extends StageDrawing {
  /* ---- what a person does ---- */

  protected override listen(): void {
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
  /** Gives up what is being drawn; answers whether something was. */
  giveUp(): boolean {
    const { gesture } = this;
    gesture?.();
    return !!gesture;
  }
}
