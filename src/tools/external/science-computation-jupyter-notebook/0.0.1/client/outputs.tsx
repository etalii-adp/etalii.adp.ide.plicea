/* What the outputs a cell left look like (etalii.adp spec 123, FR-024 and FR-025): a stream as a terminal shows it, in
   red where it is stderr; an error with its name, value and traceback in their colours; a bundle as its richest kind
   that is drawn here, with a row to switch to another kind it holds. Nothing an output holds runs: HTML is drawn in a
   closed frame that runs no script and loads nothing from the network, SVG as a picture, and JavaScript and widgets as
   their plain text with a line that says why. */
import type { ComponentChildren, VNode } from 'preact';
import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import { Markdown, treeOf } from '../../../../base/library-markdown/0.0.1/client/public';
import { isJsonKind, type Bundle, type Output } from '../format/model';
import { asTerminal, kindsOf, shownKindOf } from '../format/outputs';
import { piecesOf } from './ansi';

/* what draws a formula, handed in by the editor */
export type Formula = (latex: string, display: boolean) => ComponentChildren;

/** A text with ANSI codes drawn in its colours. */
export const Ansi = ({ text }: { text: string }): VNode => (
  <>
    {piecesOf(text).map((piece, at) => {
      const classes = [
        piece.fg && !piece.fg.startsWith('rgb') ? `jn-fg-${piece.fg}` : '',
        piece.bg && !piece.bg.startsWith('rgb') ? `jn-bg-${piece.bg}` : '',
        piece.bold ? 'jn-bold' : '',
        piece.faint ? 'jn-faint' : '',
        piece.italic ? 'jn-italic' : '',
        piece.underline ? 'jn-underline' : '',
      ]
        .filter(Boolean)
        .join(' ');
      const style = [
        piece.fg?.startsWith('rgb') ? `color:${piece.fg}` : '',
        piece.bg?.startsWith('rgb') ? `background:${piece.bg}` : '',
      ]
        .filter(Boolean)
        .join(';');
      return classes || style ? (
        <span key={at} class={classes || undefined} style={style || undefined}>
          {piece.text}
        </span>
      ) : (
        piece.text
      );
    })}
  </>
);

/* the page an HTML output is drawn in: no script, nothing from the network, pictures only as data */
const POLICY = "default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:";
/* how the frame draws what it holds: as the page does, light or dark, and on no ground of its own */
const frameStyle = (dark: boolean): string =>
  `:root{color-scheme:${dark ? 'dark' : 'light'}}body{margin:0;font:13px/1.45 system-ui,sans-serif;color:${dark ? '#dcdcdc' : '#1f1f1f'};background:transparent;overflow-x:auto}` +
  `table{border-collapse:collapse;font-size:12px}th,td{padding:3px 8px;border-bottom:1px solid ${dark ? '#444' : '#ddd'};text-align:right}th{font-weight:600}` +
  `tbody tr:nth-child(odd){background:${dark ? '#2b2b2b' : '#f5f5f5'}}a{color:inherit}`;

/** HTML drawn in a closed frame: its scripts do not run (the frame is sandboxed without them) and it reaches nothing,
    by the policy it carries; it is as high as what it holds. */
export function ClosedHtml({ html, dark }: { html: string; dark: boolean }): VNode {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(40);
  const measure = (): void => {
    const body = frame.current?.contentDocument?.documentElement;
    if (body) {
      setHeight(Math.min(Math.max(body.scrollHeight, 20), 1200));
    }
  };
  useLayoutEffect(measure, [html]);
  const doc = `<!doctype html><html><head><meta charset="utf-8"><meta name="color-scheme" content="${dark ? 'dark' : 'light'}"><meta http-equiv="Content-Security-Policy" content="${POLICY}"><style>${frameStyle(dark)}</style></head><body>${html}</body></html>`;
  return (
    <iframe
      ref={frame}
      class="jn-html"
      title="HTML output"
      sandbox="allow-same-origin"
      referrerpolicy="no-referrer"
      srcdoc={doc}
      style={`height:${height}px`}
      onLoad={measure}
    />
  );
}

const textOf = (value: unknown): string => (typeof value === 'string' ? value : JSON.stringify(value, null, 1));

/* a picture of a bundle, as data; one whose background is clear shows on a light ground in either appearance */
const Picture = ({
  kind,
  value,
  metadata,
}: {
  kind: string;
  value: unknown;
  metadata: Readonly<Record<string, unknown>>;
}): VNode => {
  const sized = metadata[kind] as { width?: number; height?: number } | undefined;
  const source =
    kind === 'image/svg+xml'
      ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(textOf(value))}`
      : `data:${kind};base64,${textOf(value).replace(/\s+/g, '')}`;
  return (
    <img
      class="jn-picture"
      alt={kind}
      src={source}
      {...(sized?.width ? { width: sized.width } : {})}
      {...(sized?.height ? { height: sized.height } : {})}
    />
  );
};

/** One kind of a bundle drawn. */
export function Kind({
  kind,
  data,
  metadata,
  formula,
  dark,
}: {
  kind: string;
  data: Bundle;
  metadata: Readonly<Record<string, unknown>>;
  formula: Formula;
  dark: boolean;
}): VNode {
  const value = data[kind];
  if (kind === 'text/html') {
    return <ClosedHtml html={textOf(value)} dark={dark} />;
  }
  if (kind === 'text/markdown') {
    return (
      <div class="jn-md">
        <Markdown tree={treeOf(textOf(value), { math: true })} follow={() => undefined} formula={formula} />
      </div>
    );
  }
  if (kind === 'text/latex') {
    const latex = textOf(value)
      .trim()
      .replace(/^\$\$?|\$\$?$/g, '');
    return <div class="jn-latex">{formula(latex, true)}</div>;
  }
  if (kind.startsWith('image/')) {
    return <Picture kind={kind} value={value} metadata={metadata} />;
  }
  if (kind === 'application/javascript' || kind.startsWith('application/vnd.jupyter.widget')) {
    const plain = data['text/plain'];
    return (
      <div class="jn-held">
        <div class="jn-why">
          {kind === 'application/javascript'
            ? 'This output is a script, which a saved notebook does not run here.'
            : 'This output is a widget, which needs the kernel that made it to show.'}
        </div>
        {typeof plain === 'string' ? (
          <pre class="jn-text">
            <Ansi text={plain} />
          </pre>
        ) : null}
      </div>
    );
  }
  if (isJsonKind(kind)) {
    return <pre class="jn-text jn-json">{JSON.stringify(value, null, 2)}</pre>;
  }
  return (
    <pre class="jn-text">
      <Ansi text={textOf(value)} />
    </pre>
  );
}

/** A bundle: its richest kind, and a row to switch to the others it holds. */
function BundleShown({
  data,
  metadata,
  formula,
  dark,
}: {
  data: Bundle;
  metadata: Readonly<Record<string, unknown>>;
  formula: Formula;
  dark: boolean;
}): VNode {
  const kinds = kindsOf(data);
  const [chosen, choose] = useState<string | undefined>(undefined);
  const kind = chosen && kinds.includes(chosen) ? chosen : shownKindOf(data);
  if (!kind) {
    return <div class="jn-why">This output holds nothing.</div>;
  }
  return (
    <div class="jn-bundle">
      <Kind kind={kind} data={data} metadata={metadata} formula={formula} dark={dark} />
      {kinds.length > 1 ? (
        <div class="jn-kinds" role="group" aria-label="Show this output as">
          {kinds.map(one => (
            <button
              key={one}
              type="button"
              class={'jn-kind' + (one === kind ? ' on' : '')}
              aria-pressed={one === kind}
              onClick={(event: MouseEvent) => {
                event.stopPropagation();
                choose(one);
              }}
            >
              {one}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** One output of a cell. */
export function OutputShown({ output, formula, dark }: { output: Output; formula: Formula; dark: boolean }): VNode {
  switch (output.type) {
    case 'stream':
      return (
        <pre class={'jn-text jn-stream' + (output.name === 'stderr' ? ' jn-stderr' : '')}>
          <Ansi text={asTerminal(output.text)} />
        </pre>
      );
    case 'error':
      return (
        <pre class="jn-text jn-error">
          {output.traceback.length ? (
            <Ansi text={output.traceback.join('\n')} />
          ) : (
            <>
              <span class="jn-bold">{output.name}</span>: <Ansi text={output.value} />
            </>
          )}
        </pre>
      );
    case 'unknown':
      return <div class="jn-why">An output of the type "{output.name}", which nbformat does not know.</div>;
    default:
      return <BundleShown data={output.data} metadata={output.metadata} formula={formula} dark={dark} />;
  }
}
