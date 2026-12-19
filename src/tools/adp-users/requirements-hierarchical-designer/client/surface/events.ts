/* The types of events and of what a component holds, under the names the surface's parts are written with: each is
   Preact's own, so a part reads the same here as in the standalone IDE it comes from. */
import type {
  ComponentChildren,
  CSSProperties as Styles,
  HTMLAttributes as Attributes,
  RefObject as Ref,
  TargetedFocusEvent,
  TargetedKeyboardEvent,
  TargetedMouseEvent,
  TargetedPointerEvent,
} from 'preact';

export type ReactNode = ComponentChildren;
export type RefObject<T> = Ref<T>;
export type CSSProperties = Styles;
export type HTMLAttributes<T extends EventTarget = HTMLElement> = Attributes<T>;
export type KeyboardEvent<T extends EventTarget = HTMLElement> = TargetedKeyboardEvent<T>;
export type MouseEvent<T extends EventTarget = HTMLElement> = TargetedMouseEvent<T>;
export type FocusEvent<T extends EventTarget = HTMLElement> = TargetedFocusEvent<T>;
export type PointerEvent<T extends EventTarget = HTMLElement> = TargetedPointerEvent<T>;

/* gives a field the focus when it is drawn, as a field that opens for typing at once has it: one function, so that it
   is asked once per field and not at every draw */
export const focused = (field: HTMLElement | null): void => field?.focus();
