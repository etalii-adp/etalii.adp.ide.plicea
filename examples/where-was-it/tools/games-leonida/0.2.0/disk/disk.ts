/* The file of a map, in YAML: readable text, in which a find can be typed too. A map that says where its sketch lies in
   the game (origin) is written with every place in the meters of the game, x to the east and y to the north, as the game
   and the maps of others say them; while it is open its places are on the sketch, as those of any map. */
import { yamlForm } from '../../../../ide/ide-settings/0.0.1/disk/public';
import { type At, emptyDocument, type ToolDocument } from '../document';
import { type Frame, toGame, toSketch } from '../model/base';
import { frameOf } from '../model/based';

const plain = yamlForm<ToolDocument>({ identified: false, empty: emptyDocument });

const isAt = (at: unknown): at is At =>
  Array.isArray(at) && at.length === 2 && at.every(one => typeof one === 'number');
/* a document with every place of it put elsewhere, and every distance made longer or shorter */
function moved(doc: ToolDocument, place: (at: At) => At, far: (steps: number) => number): ToolDocument {
  const at = <T extends { at?: At }>(one: T): T => (isAt(one.at) ? { ...one, at: place(one.at) } : one);
  const list = <T>(of: T[] | undefined): T[] => (Array.isArray(of) ? of : []);
  return {
    ...doc,
    land: list(doc.land).map(one => ({
      ...one,
      shore: list(one.shore).map(point => (isAt(point) ? place(point) : point)),
    })),
    regions: list(doc.regions).map(one => ({
      ...at(one),
      reach: typeof one.reach === 'number' ? far(one.reach) : one.reach,
    })),
    heights: list(doc.heights).map(at),
    places: list(doc.places).map(at),
    routes: list(doc.routes).map(one => ({ ...one, stops: list(one.stops).map(at) })),
  };
}
const frame = (doc: ToolDocument): Frame | undefined =>
  Array.isArray(doc.origin) && typeof doc.wide === 'number' ? frameOf(doc) : undefined;
/** A document as it is read from its file: on the sketch. */
export function opened(doc: ToolDocument): ToolDocument {
  const where = frame(doc);
  return where
    ? moved(
        doc,
        at => toSketch(where, at),
        meters => Math.round((meters / where.unit) * 100) / 100,
      )
    : doc;
}
/** A document as it is written to its file: in the meters of the game where it says where it lies there. */
export function written(doc: ToolDocument): ToolDocument {
  const where = frame(doc);
  return where
    ? moved(
        doc,
        at => {
          const [x, y] = toGame(where, at);
          return [Math.round(x), Math.round(y)];
        },
        steps => Math.round(steps * where.unit),
      )
    : doc;
}
export const form: typeof plain = {
  ...plain,
  read: source => {
    const read = plain.read(source);
    return 'document' in read ? { ...read, document: opened(read.document) } : read;
  },
  write: (identity, document) => plain.write(identity, written(document)),
  text: {
    ...plain.text,
    read: source => opened(plain.text.read(source) as ToolDocument),
    write: (document, was) => plain.text.write(written(document), was),
    shared: (identity, document) => plain.text.shared(identity, written(document)),
  },
};
