/* Shapes that what a tool works its documents out with and what draws them both name, so that the first reaches for
   nothing of a page: a document that is only read, a point, and how a plane is zoomed and moved. */

/** A document as a tool reads it: nothing in it can be written to; a tool that changes one makes a copy and hands it to
    the store. */
export type DeepReadonly<T> =
  T extends Array<infer E>
    ? number extends T['length']
      ? ReadonlyArray<DeepReadonly<E>>
      : { readonly [K in keyof T]: DeepReadonly<T[K]> }
    : T extends object
      ? { readonly [K in keyof T]: DeepReadonly<T[K]> }
      : T;

/** A point of a plane. */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** How far a plane is zoomed (k), and where its origin is on the room it shows in, in pixels of the page. */
export interface PlaneView {
  x: number;
  y: number;
  k: number;
}

/* What a kind is called: what it belongs to and what it is, with hyphens between (knowledge-mind-map). It is the one id
   of a tool: the name of its folder, what an item of it says its kind is, its type after adp/, and what its settings
   are kept under. */
export type KindName = `${string}-${string}`;
