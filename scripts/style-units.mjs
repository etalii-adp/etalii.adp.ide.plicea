/* No style object gives a length as a bare number: node scripts/style-units.mjs

   Preact 11 sets a style's value as it is given, where Preact 10 added px to a number. A length without its unit is no
   length, so the browser drops it, and `style={{ left: 12 }}` leaves the element where it was: the tooltips of the
   Settings dialog showed far from their icons that way. Preact's own types still take a number for every property, so
   this check type-checks the pages once more, against a copy of Preact's types in which a style property takes a
   number only where the number has no unit (UNITLESS) and a name of no CSS property only as a custom property. Every style is then a string with its unit, or a number that
   needs none. The copy is made under node_modules/.cache/, and the project is checked with tsconfig.json's files and
   options, with only where preact is read from changed. */
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

/* the properties whose number is the value itself, not a length (the same as Preact 10 left without px) */
const UNITLESS = [
  'animationIterationCount',
  'aspectRatio',
  'columnCount',
  'columns',
  'fillOpacity',
  'flex',
  'flexGrow',
  'flexShrink',
  'floodOpacity',
  'fontWeight',
  'gridArea',
  'gridColumn',
  'gridColumnEnd',
  'gridColumnStart',
  'gridRow',
  'gridRowEnd',
  'gridRowStart',
  'lineClamp',
  'lineHeight',
  'opacity',
  'order',
  'orphans',
  'scale',
  'stopOpacity',
  'strokeMiterlimit',
  'strokeOpacity',
  'tabSize',
  'widows',
  'zIndex',
  'zoom',
];

const root = resolve('.');
const copy = resolve('node_modules/.cache/style-units/preact');
rmSync(copy, { recursive: true, force: true });
mkdirSync(copy, { recursive: true });
cpSync(resolve('node_modules/preact'), copy, { recursive: true });

const dom = resolve(copy, 'src/dom.d.ts');
const types = readFileSync(dom, 'utf8');
const ANY =
  /(\[key in keyof Omit<[^>]*>\]\?: )string \| number \| null \| undefined;(\s*\};\s*export type AllCSSProperties = \{\s*\[key: string\]: )string \| number \| null \| undefined;/;
if (!ANY.test(types)) {
  console.error(
    'style-units: the style types of node_modules/preact/src/dom.d.ts are no longer as this check knows them; ' +
      'say again in scripts/style-units.mjs which of their properties take a number',
  );
  process.exit(1);
}
const unitless = UNITLESS.map(key => `'${key}'`).join(' | ');
/* a property of CSSStyleDeclaration takes a number only where it is unitless, and any other name only a custom
   property, as a string: an index signature for every name would have to take the numbers of the unitless ones too */
writeFileSync(
  dom,
  types.replace(ANY, (_, property, rest) =>
    `${property}(key extends ${unitless} ? string | number : string) | null | undefined;${rest}string | null | undefined;`.replace(
      '[key: string]:',
      '[key: `--${string}`]:',
    ),
  ),
);
const config = resolve('node_modules/.cache/style-units/tsconfig.json');
const at = path => resolve(copy, path);
writeFileSync(
  config,
  JSON.stringify(
    {
      extends: resolve(root, 'tsconfig.json'),
      compilerOptions: {
        paths: {
          preact: [at('src/index.d.ts')],
          'preact/hooks': [at('hooks/src/index.d.ts')],
          'preact/jsx-runtime': [at('jsx-runtime/src/index.d.ts')],
          'preact/jsx-dev-runtime': [at('jsx-runtime/src/index.d.ts')],
          'preact/compat': [at('compat/src/index.d.ts')],
        },
      },
    },
    null,
    2,
  ),
);

try {
  /* through node, since Windows does not start node_modules/.bin/tsc, which is a script of a shell */
  execFileSync(process.execPath, [resolve('node_modules/typescript/bin/tsc'), '--noEmit', '-p', config], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
    maxBuffer: 64 * 1024 * 1024,
  });
} catch (error) {
  console.error(error.stdout ?? '');
  /* a compiler that did not start says nothing of a style: what went wrong is told as it is */
  if (!/error TS\d+/.test(error.stdout ?? '')) {
    throw error;
  }
  console.error(
    'style-units: a style above gives a length as a bare number, which Preact 11 does not turn into px: ' +
      'write it as a string with its unit, as `${n}px`',
  );
  process.exit(1);
}
