/* What an image is drawn with, on the page and in the file it is saved as alike: the picture, turned, mirrored and
   adjusted, and everything that is drawn on it, each an object of Fabric.js in pixels of the picture as it stands. */
import {
  fabric,
  savedAs,
  withKept,
  type Fabric,
  type ImageFormat,
} from '../../../../libraries/library-image/0.0.1/client/public';
import type { DeepReadonly } from '../../../../../core/client/portal/tool/kit';
import type { Effect, ImageDocument, Mark } from '../document';
import { ARROW_HEAD, ARROW_SPREAD, asItIs, LINE_HEIGHT, shownBox, turnedSize } from '../format/operations';
import type { Worked } from './sessions';

export type Drawable = DeepReadonly<ImageDocument>;
export type DrawnMark = DeepReadonly<Mark>;

/* the frame and the handles of what is selected, to be seen on a light and a dark picture alike */
export const HANDLES = {
  borderColor: '#1f6feb',
  borderScaleFactor: 1.5,
  cornerColor: '#ffffff',
  cornerStrokeColor: '#1f6feb',
  cornerStyle: 'circle',
  cornerSize: 11,
  transparentCorners: false,
} as const;
/* a line is found by a click this near to it, in pixels of the screen */
export const NEAR = 6;

/* what makes a filter; Fabric.js says of Sepia that it is a class with its types filled in, which SonarQube takes for no
   class at all (S2999) */
interface FilterMade {
  new (): Fabric.filters.BaseFilter<string>;
}

/* the filters of the picture: how each colour is changed, then the effect */
function filtersOf(F: typeof Fabric, doc: Drawable): Array<Fabric.filters.BaseFilter<string>> {
  const { brightness, contrast, saturation } = doc.adjust;
  const Sepia: FilterMade = F.filters.Sepia;
  const effects: Readonly<Record<Effect, () => Array<Fabric.filters.BaseFilter<string>>>> = {
    none: () => [],
    greyscale: () => [new F.filters.Grayscale()],
    sepia: () => [new Sepia()],
    negative: () => [new F.filters.Invert()],
  };
  return [
    ...(brightness ? [new F.filters.Brightness({ brightness: brightness / 100 })] : []),
    ...(contrast ? [new F.filters.Contrast({ contrast: contrast / 100 })] : []),
    ...(saturation ? [new F.filters.Saturation({ saturation: saturation / 100 })] : []),
    ...effects[doc.effect](),
  ];
}
/** What the filters of the picture depend on: it is worked out again only where this changes. */
export const coloursOf = (doc: Drawable): string => JSON.stringify([doc.adjust, doc.effect]);

/** Gives the picture the colours the document says. */
export function colourPicture(F: typeof Fabric, picture: Fabric.FabricImage, doc: Drawable): void {
  picture.filters = filtersOf(F, doc);
  picture.applyFilters();
}
/** Turns and mirrors the picture as the document says. */
export function placePicture(picture: Fabric.FabricImage, doc: Drawable): void {
  const { width, height } = turnedSize({ width: picture.width, height: picture.height }, doc.turn);
  picture.set({
    left: width / 2,
    top: height / 2,
    angle: doc.mirrored ? -doc.turn : doc.turn,
    flipX: doc.mirrored,
  });
  picture.setCoords();
}
/* The picture of an image document as Fabric draws it, turned and flipped as the document says. */
export function pictureOf(F: typeof Fabric, from: HTMLImageElement, doc: Drawable): Fabric.FabricImage {
  const picture = new F.FabricImage(from, {
    width: from.naturalWidth,
    height: from.naturalHeight,
    originX: 'center',
    originY: 'center',
    selectable: false,
    evented: false,
    objectCaching: false,
  });
  colourPicture(F, picture, doc);
  placePicture(picture, doc);
  return picture;
}

/** Something that is drawn on the picture. */
export function objectOf(F: typeof Fabric, mark: DrawnMark): Fabric.FabricObject {
  const placed = {
    ...HANDLES,
    left: mark.x,
    top: mark.y,
    originX: 'center',
    originY: 'center',
    angle: mark.angle ?? 0,
    objectCaching: false,
    lockScalingFlip: true,
  } as const;
  const lined = {
    ...placed,
    stroke: mark.colour,
    strokeWidth: mark.line ?? 1,
    strokeUniform: true,
    /* only the line itself is clicked: what is inside of it can be too */
    perPixelTargetFind: true,
    fill: mark.filled ? mark.colour : 'transparent',
  };
  switch (mark.kind) {
    case 'box':
      return new F.Rect({ ...lined, width: mark.width, height: mark.height, strokeLineJoin: 'round' });
    case 'oval':
      return new F.Ellipse({ ...lined, rx: mark.width / 2, ry: mark.height / 2 });
    case 'arrow': {
      const half = mark.width / 2;
      const head = Math.min((mark.line ?? 1) * ARROW_HEAD, mark.width);
      const tip = { x: half, y: 0 };
      const arrow = new F.Polyline(
        [
          { x: -half, y: 0 },
          tip,
          { x: half - head, y: -head * ARROW_SPREAD },
          tip,
          { x: half - head, y: head * ARROW_SPREAD },
        ],
        { ...lined, fill: 'transparent', strokeLineCap: 'round', strokeLineJoin: 'round' },
      );
      /* only its length and where it points are changed by its handles */
      arrow.setControlsVisibility({ mt: false, mb: false, tl: false, tr: false, bl: false, br: false });
      return arrow;
    }
    case 'pen': {
      const points = mark.points ?? [];
      return new F.Polyline(
        points.flatMap((share, at) =>
          at % 2 ? [] : [{ x: share * mark.width, y: (points[at + 1] ?? 0) * mark.height }],
        ),
        { ...lined, fill: 'transparent', strokeLineCap: 'round', strokeLineJoin: 'round' },
      );
    }
    case 'text': {
      const text = new F.Textbox(mark.text ?? '', {
        ...placed,
        width: mark.width,
        fill: mark.colour,
        fontSize: mark.size ?? 12,
        fontFamily: 'Arial, Helvetica, sans-serif',
        lineHeight: LINE_HEIGHT,
      });
      text.setControlsVisibility({ mt: false, mb: false });
      return text;
    }
  }
}

/** What was done to a picture as a file of a format, as large as what shows of it. A picture nothing was done to is its own
    file, byte for byte, in its own format. */
export async function fileOf({ from, doc }: Pick<Worked, 'from' | 'doc'>, format: ImageFormat): Promise<Uint8Array> {
  if (format === from.info.format && asItIs(doc) && !doc.marks.length) {
    return from.bytes;
  }
  const { picture } = from;
  const F = await fabric();
  const box = shownBox(doc, turnedSize({ width: picture.naturalWidth, height: picture.naturalHeight }, doc.turn));
  const canvas = new F.StaticCanvas(undefined, {
    width: box.width,
    height: box.height,
    enableRetinaScaling: false,
    renderOnAddRemove: false,
  });
  try {
    canvas.setViewportTransform([1, 0, 0, 1, -box.x, -box.y]);
    canvas.add(pictureOf(F, picture, doc), ...doc.marks.map(mark => objectOf(F, mark)));
    canvas.renderAll();
    return withKept(await savedAs(canvas.lowerCanvasEl, format), from.kept);
  } finally {
    void canvas.dispose();
  }
}
