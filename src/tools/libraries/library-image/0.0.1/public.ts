/* The public face of the image library for both sides: what a file is as a picture, by its bytes (format.ts), its pixels
   read, changed, drawn on and written without a browser (codec.ts, pixels.ts, raster.ts), and what is kept of a file that
   is written anew (kept.ts), which the checks, the agent and a collaboration ask wherever they run. A page draws and
   saves a picture with client/public.ts. */
export {
  FORMAT_LABELS,
  IMAGE_ENDINGS,
  type ImageFormat,
  imageInfo,
  type ImageInfo,
  isImageName,
  jpegParts,
  MEDIA_TYPES,
  orientationIn,
  pngParts,
} from './format';
export { decoded, encoded, jpegOf, MOST_PIXELS, QUALITY } from './codec';
export { type Kept, keptOf, withKept } from './kept';
export {
  type Colouring,
  colourPixels,
  croppedPixels,
  mirroredPixels,
  newPixels,
  onWhite,
  type Pixels,
  smallerPixels,
  turnedPixels,
} from './pixels';
export {
  ellipse,
  fill,
  lettersMissing,
  type Outline,
  type Place,
  stroke,
  textLines,
  textOutlines,
  textWide,
} from './raster';
