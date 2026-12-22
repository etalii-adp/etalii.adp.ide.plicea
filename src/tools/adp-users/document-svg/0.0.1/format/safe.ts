/* What of an SVG is drawn on the page (the file itself keeps everything it holds). An SVG can carry programs, load
   pages and pictures from elsewhere and hold whole web pages, and it is opened here within the page that has a
   person's project open. So nothing is handed to the browser as it is written: the drawing is made anew of the elements and
   the attributes of SVG that draw, each named here, with the ways out of the file closed. Scripts, handlers of events,
   foreign content, animations and links are not among them; a reference leads to an id of the same file, and a picture is
   drawn only where the file holds it itself. */
import type { XmlElement } from '../../../../libraries/library-xml/0.0.1/public';
import { declarationsOf, rulesOf } from './style';
import type { SvgDocument, SvgNode } from './read';

/* an element as it is drawn: what it is, what is set of it, and what it holds */
export interface SafeNode {
  readonly name: string;
  readonly key?: string;
  readonly attributes: Readonly<Record<string, string>>;
  readonly children: ReadonlyArray<SafeNode | string>;
}

const ELEMENTS = new Set(
  (
    'svg g defs symbol use switch a path rect circle ellipse line polyline polygon text tspan textPath image title desc ' +
    'linearGradient radialGradient stop pattern clipPath mask marker style filter feBlend feColorMatrix ' +
    'feComponentTransfer feComposite feConvolveMatrix feDiffuseLighting feDisplacementMap feDistantLight feDropShadow ' +
    'feFlood feFuncA feFuncB feFuncG feFuncR feGaussianBlur feImage feMerge feMergeNode feMorphology feOffset ' +
    'fePointLight feSpecularLighting feSpotLight feTile feTurbulence'
  ).split(' '),
);
/* the properties that say what something looks like, as an attribute and in a style */
const LOOKS = new Set(
  (
    'alignment-baseline baseline-shift clip-path clip-rule color color-interpolation color-interpolation-filters ' +
    'direction display dominant-baseline fill fill-opacity fill-rule filter flood-color flood-opacity font font-family ' +
    'font-size font-size-adjust font-stretch font-style font-variant font-weight image-rendering isolation ' +
    'letter-spacing lighting-color line-height marker marker-end marker-mid marker-start mask mask-type mix-blend-mode opacity ' +
    'overflow paint-order shape-rendering stop-color stop-opacity stroke stroke-dasharray stroke-dashoffset ' +
    'stroke-linecap stroke-linejoin stroke-miterlimit stroke-opacity stroke-width text-align text-anchor ' +
    'text-decoration text-rendering text-transform transform transform-box transform-origin unicode-bidi vector-effect ' +
    'visibility white-space word-spacing writing-mode'
  ).split(' '),
);
/* the other attributes: where things are, how large, and what paints and filters are made of */
const PLACES = new Set(
  (
    'id class amplitude azimuth baseFrequency bias clipPathUnits cx cy d diffuseConstant divisor dx dy edgeMode elevation ' +
    'exponent filterUnits fr fx fy gradientTransform gradientUnits height in in2 intercept k1 k2 k3 k4 kernelMatrix ' +
    'kernelUnitLength lengthAdjust limitingConeAngle markerHeight markerUnits markerWidth maskContentUnits maskUnits method ' +
    'mode numOctaves offset operator order orient pathLength patternContentUnits patternTransform patternUnits points ' +
    'pointsAtX pointsAtY pointsAtZ preserveAlpha preserveAspectRatio primitiveUnits r radius refX refY result rotate rx ry ' +
    'scale seed side slope spacing specularConstant specularExponent spreadMethod startOffset stdDeviation ' +
    'stitchTiles surfaceScale tableValues targetX targetY textLength type values viewBox width x x1 x2 xChannelSelector y ' +
    'y1 y2 yChannelSelector z'
  ).split(' '),
);

/* a reference into the same file */
const INSIDE = /^url\(\s*(?:#[^)"'\\]+|"#[^)"'\\]+"\s*|'#[^)"'\\]+'\s*)\)$/;
/* a picture the file holds: its bytes as a data address, of a kind that runs nothing. An SVG in an SVG is drawn by the
   browser as a picture, which runs no script and loads nothing. */
const PICTURE = /^data:image\/(?:png|jpe?g|gif|webp|avif|bmp|svg\+xml)[;,]/i;
export const isHeldPicture = (address: string): boolean => PICTURE.test(address);

/** Whether a value of a property leads nowhere outside the file. */
export function isSafeValue(value: string): boolean {
  /* an escape could spell what is looked for here */
  if (/[\\<>]|expression|javascript:|@import/i.test(value)) {
    return false;
  }
  /* a function that takes an address takes one into the file, and image-set and src take none */
  const addresses = value.match(/url\([^)]*\)?/gi) ?? [];
  return (
    addresses.every(one => INSIDE.test(one)) && !/(?:image|image-set|src|attr|env|element|paint)\s*\(/i.test(value)
  );
}
const safeStyle = (style: string): string =>
  declarationsOf(style)
    .filter(({ name, value }) => (LOOKS.has(name) || /^--[\w-]+$/.test(name)) && isSafeValue(value))
    .map(({ name, value }) => `${name}:${value}`)
    .join(';');
/** A style sheet with the rules that say what something looks like, and nothing else of it. */
export const safeRules = (sheet: string): string =>
  rulesOf(sheet)
    .flatMap(({ selectors, declarations }) => {
      const names = selectors.filter(one => /^[\w\s.#>+~*:()[\]="'|^$-]+$/.test(one) && !/:(?:host|root\b)/i.test(one));
      const says = safeStyle(declarations.map(({ name, value }) => `${name}:${value}`).join(';'));
      return names.length && says ? [`${names.join(',')}{${says}}`] : [];
    })
    .join('\n');

/* one attribute as it is drawn; none where it is not */
function safeAttribute(element: XmlElement, name: string, value: string): readonly [string, string] | undefined {
  if (name === 'style') {
    return [name, safeStyle(value)];
  }
  if (/^(?:\w+:)?href$/.test(name)) {
    const address = value.trim();
    const isPicture = element.local === 'image' || element.local === 'feImage';
    return address.startsWith('#') || (isPicture && isHeldPicture(address)) ? ['href', address] : undefined;
  }
  if (name === 'xml:space') {
    return value === 'preserve' ? [name, value] : undefined;
  }
  return (LOOKS.has(name) || PLACES.has(name)) && isSafeValue(value) ? [name, value] : undefined;
}

/** What is drawn of a file: its elements that are safe to draw, each with the key it is selected by. */
export function safeTree(document: SvgDocument): SafeNode | undefined {
  const keys = new Map<XmlElement, SvgNode>([...document.byKey.values()].map(node => [node.element, node]));
  const read = (element: XmlElement): SafeNode | undefined => {
    const node = keys.get(element);
    if (!node || !ELEMENTS.has(node.local)) {
      return undefined;
    }
    /* a link draws what it holds, and leads nowhere here */
    const name = node.local === 'a' ? 'g' : node.local;
    const attributes: Record<string, string> = {};
    for (const one of element.attributes) {
      const safe = safeAttribute(element, one.name, one.value);
      if (safe) {
        attributes[safe[0]] = safe[1];
      }
    }
    if (name === 'style') {
      const text = element.children.map(one => (one.kind === 'text' ? one.text : '')).join('');
      return { name, attributes: {}, children: [safeRules(text)] };
    }
    const children = element.children.flatMap((one): Array<SafeNode | string> => {
      if (one.kind === 'element') {
        const child = read(one);
        return child ? [child] : [];
      }
      return ['text', 'tspan', 'textPath', 'title', 'desc'].includes(name) ? [one.text] : [];
    });
    return { name, ...(node.drawn ? { key: node.key } : {}), attributes, children };
  };
  return document.root?.local === 'svg' ? read(document.root.element) : undefined;
}

/** Whether an element of this name is drawn here at all, which a script is not. */
export const isDrawnHere = (local: string): boolean => ELEMENTS.has(local);
