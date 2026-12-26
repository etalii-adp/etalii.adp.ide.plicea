/* What a Jupyter notebook looks like (etalii.adp spec 123, FR-007, FR-020 to FR-026): a line with its kernel, language
   and version, the table of contents of its Markdown headings beside the column of its cells, and each cell with a
   gutter (its handle, its run count, and what collapses its input and outputs), its text, and under a code cell the
   outputs its last run left. A chosen cell is marked in the accent's colour, the cell typed in has a frame, and a cell
   with a problem a red bar. Everything this draws is worked out in opened.ts (useNotebook). */
import type { ComponentChildren, VNode } from 'preact';
import { keyScope, LevelHead, SURFACE, type MenuEntry } from '../../../../../core/client/common/tool/kit';
import { highlight } from '../../../../base/library-designers/0.0.1/client/public';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { headingsOf, Markdown, treeOf } from '../../../../base/library-markdown/0.0.1/client/public';
import { kernelOf, languageOf, outputsOf, type Cell } from '../format/model';
import { STATUS_SAID, timeSaid } from './running';
import { OutputShown, type Formula } from './outputs';
import { cellKey, languageNamed } from './shared';
import { toolboxGroups } from './toolbox';
import { landingIn, useNotebook, viewWith, type NotebookShown } from './opened';

/* A formula, drawn as the LaTeX it is written in, set apart as math, until the math tools' library draws it
   (library-math, spec 121). */
const formula: Formula = (latex: string, display: boolean): ComponentChildren => (
  <code class={'jn-tex' + (display ? ' jn-tex-display' : '')} title="Formula in LaTeX">
    {latex}
  </code>
);

const TYPES = { code: 'Code', markdown: 'Markdown', raw: 'Raw' } as const;
const DRAG = 'application/x-plicea-notebook-cells';

export const Notebook = (props: NotebookShown): VNode => {
  const f = useNotebook(props);
  if (f.stop === 0) {
    return <div class="tool jn"></div>;
  }
  const { notebook, read, chosenKeys, editing } = f;
  const language = languageNamed(languageOf(notebook));
  const kernel = kernelOf(notebook);
  const dark = document.documentElement.dataset.theme !== 'light';
  const problems = new Map<number, string>();
  for (const finding of read.findings) {
    if (finding.cell && !problems.has(finding.cell.index)) {
      problems.set(finding.cell.index, finding.message);
    }
  }
  /* the headings of the Markdown cells, each with the cell it is in */
  const headings = notebook.cells.flatMap(cell =>
    cell.type === 'markdown' ? headingsOf(treeOf(f.sourceOf(cell))).map(heading => ({ ...heading, cell })) : [],
  );

  /* a picture of a Markdown cell: one of its attachments, a picture on the web, and else its words */
  const pictureOf =
    (cell: Cell) =>
    (address: string, alt: string): ComponentChildren => {
      if (address.startsWith('attachment:')) {
        const bundle = cell.attachments[decodeURIComponent(address.slice('attachment:'.length))];
        const kind = bundle && Object.keys(bundle).find(one => one.startsWith('image/'));
        const value = kind ? bundle[kind] : undefined;
        if (kind && typeof value === 'string') {
          return (
            <img
              class="jn-picture"
              alt={alt}
              src={
                kind === 'image/svg+xml'
                  ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(value)}`
                  : `data:${kind};base64,${value.replace(/\s+/g, '')}`
              }
            />
          );
        }
      }
      if (address.startsWith('https://')) {
        return <img class="jn-picture" alt={alt} src={address} />;
      }
      return alt;
    };

  /* cells dragged by their handle land where the line shows, before the cell whose middle is below the pointer */
  const over = (event: DragEvent): void => {
    if (!event.dataTransfer?.types.includes(DRAG) || f.locked) {
      return;
    }
    event.preventDefault();
    const at = landingIn(event.currentTarget as HTMLElement, event.clientY);
    if (at !== f.landing) {
      f.land(at);
    }
  };
  const drop = (event: DragEvent): void => {
    const keys = event.dataTransfer?.getData(DRAG);
    f.land(null);
    if (!keys) {
      return;
    }
    event.preventDefault();
    f.moveTo(keys.split(' '), landingIn(event.currentTarget as HTMLElement, event.clientY));
  };
  const left = (event: DragEvent): void => {
    const to = event.relatedTarget as Node | null;
    if (!to || !(event.currentTarget as HTMLElement).contains(to)) {
      f.land(null);
    }
  };

  /* a cell, drawn by a call rather than as a component of its own, so that the field typed in stays the same element */
  const cellShown = (cell: Cell): VNode => {
    const key = cellKey(cell);
    const chosen = chosenKeys.includes(key);
    const typing = editing === key;
    const jupyter = (cell.metadata.jupyter ?? {}) as { source_hidden?: unknown; outputs_hidden?: unknown };
    const inputHidden = jupyter.source_hidden === true;
    const outputsHidden = jupyter.outputs_hidden === true || cell.metadata.collapsed === true;
    const source = f.sourceOf(cell);
    const problem = problems.get(cell.index);
    const code = cell.type === 'code';
    /* a cell that waits or runs shows [*], and while it runs the outputs that came so far */
    const now = f.running.current?.key === key ? f.running.current : undefined;
    const queued = Boolean(now) || f.running.waiting.includes(key);
    const outputs = now ? outputsOf(now.running.outputs) : cell.outputs;
    const timed = f.running.timed[key];
    return (
      <div
        key={key}
        class={
          `jn-cell jn-${cell.type}` +
          (chosen ? ' sel' : '') +
          (typing ? ' jn-typing' : '') +
          (problem ? ' jn-wrong' : '') +
          (f.landing === cell.index ? ' jn-land' : '') +
          (f.landing === notebook.cells.length && cell.index === notebook.cells.length - 1 ? ' jn-land-after' : '')
        }
        role="presentation"
        data-cell={key}
        data-el={key}
        title={problem}
        onClick={event => {
          f.click(event, cell);
        }}
        onDblClick={() => {
          if (cell.type === 'markdown' || !typing) {
            f.enter(key);
          }
        }}
        onContextMenu={event => {
          f.menu(event, cell);
        }}
      >
        <div class="jn-gutter">
          <span
            class="jn-handle"
            draggable={!f.locked}
            title="Drag to move"
            onDragStart={event => {
              const keys = chosen ? chosenKeys : [key];
              event.dataTransfer?.setData(DRAG, keys.join(' '));
            }}
            onDragEnd={() => {
              f.land(null);
            }}
          >
            {ico('grip')}
          </span>
          <span
            class={'jn-prompt' + (queued ? ' jn-queued' : '')}
            title={queued ? (now ? 'Running' : 'Waiting to run') : undefined}
          >
            {code ? `[${queued ? '*' : (cell.count ?? ' ')}]:` : TYPES[cell.type]}
          </span>
          <button
            type="button"
            class="jn-fold"
            title={inputHidden ? 'Expand the input' : 'Collapse the input'}
            disabled={f.locked}
            onClick={event => {
              event.stopPropagation();
              f.hide(cell, 'source', !inputHidden);
            }}
          >
            <span class={'jn-chev' + (inputHidden ? '' : ' open')}>{ico('chev')}</span>
          </button>
        </div>
        <div class="jn-main">
          {inputHidden && !typing ? (
            <div class="jn-collapsed">{TYPES[cell.type]} hidden</div>
          ) : typing || cell.type !== 'markdown' ? (
            <div class={'jn-code' + (cell.type === 'raw' ? ' jn-rawtext' : '')}>
              <div
                class="jn-lines"
                aria-hidden="true"
                dangerouslySetInnerHTML={{
                  __html:
                    cell.type === 'code'
                      ? highlight(source || ' ', language ?? PLAIN)
                      : highlight(source || ' ', PLAIN),
                }}
              />
              {typing ? (
                <textarea
                  class="jn-typed"
                  aria-label={`The source of cell ${cell.index + 1}`}
                  spellcheck={cell.type === 'markdown'}
                  autocapitalize="off"
                  value={source}
                  ref={area => {
                    if (area && document.activeElement !== area) {
                      area.focus();
                    }
                  }}
                  onInput={event => {
                    f.type(key, event.currentTarget.value);
                  }}
                  onBlur={() => {
                    f.writeDraft();
                  }}
                />
              ) : null}
            </div>
          ) : (
            <div class="jn-md">
              {source.trim() ? (
                <Markdown
                  tree={treeOf(source, { math: true })}
                  follow={address =>
                    address.startsWith('https://') ? window.open(address, '_blank', 'noopener') : undefined
                  }
                  formula={formula}
                  picture={pictureOf(cell)}
                />
              ) : (
                <div class="jn-empty">Double-click to write Markdown</div>
              )}
            </div>
          )}
          {code && outputs.length ? (
            <div class="jn-outputs">
              <button
                type="button"
                class="jn-fold jn-fold-out"
                title={outputsHidden ? 'Expand the outputs' : 'Collapse the outputs'}
                disabled={f.locked}
                onClick={event => {
                  event.stopPropagation();
                  f.hide(cell, 'outputs', !outputsHidden);
                }}
              >
                <span class={'jn-chev' + (outputsHidden ? '' : ' open')}>{ico('chev')}</span>
              </button>
              {outputsHidden ? (
                <div class="jn-collapsed">
                  {outputs.length} output{outputs.length === 1 ? '' : 's'} hidden
                </div>
              ) : (
                <div class={'jn-output-list' + (cell.metadata.scrolled === true ? ' jn-scrolled' : '')}>
                  {outputs.map((output, at) => (
                    <OutputShown key={at} output={output} formula={formula} dark={dark} />
                  ))}
                </div>
              )}
            </div>
          ) : null}
          {code && timed && !queued ? (
            <div class={'jn-timed' + (timed.status === 'ok' ? '' : ' jn-timed-failed')}>
              {timed.status === 'aborted' ? 'Interrupted after' : 'Ran in'} {timeSaid(timed.ms)}
            </div>
          ) : null}
        </div>
      </div>
    );
  };

  return (
    <div class="tool jn" ref={keyScope(f.keys)}>
      <div class="tbody">
        <LevelHead up={f.up} />
        <div class="jn-head">
          <span class="jn-kernel" title="The kernel the notebook names">
            {kernel ? kernel.display : 'No kernel named'}
          </span>
          <span class="jn-dim">{languageOf(notebook)}</span>
          <span class="jn-dim">
            nbformat {notebook.major ?? '?'}.{notebook.minor ?? '?'}
          </span>
          <span class="jn-run">
            <button
              type="button"
              class="jn-run-button"
              title="Run all cells"
              aria-label="Run All Cells"
              disabled={f.locked}
              onClick={() => {
                runEntry(f.runActions(), 'Run All Cells');
              }}
            >
              {ico('play')}
            </button>
            <button
              type="button"
              class="jn-run-button"
              title="Interrupt the kernel"
              aria-label="Interrupt Kernel"
              disabled={f.running.status !== 'busy' && !f.running.waiting.length}
              onClick={() => {
                runEntry(f.runActions(), 'Interrupt Kernel');
              }}
            >
              {ico('stop')}
            </button>
            <button
              type="button"
              class="jn-run-button"
              title="Restart the kernel"
              aria-label="Restart Kernel"
              disabled={f.running.status === 'none' || f.running.status === 'dead'}
              onClick={() => {
                runEntry(f.runActions(), 'Restart Kernel');
              }}
            >
              {ico('reload')}
            </button>
            <span
              class={'jn-status jn-status-' + f.running.status}
              data-status={f.running.status}
              title={
                f.running.status === 'none'
                  ? 'Outputs show as the notebook keeps them; nothing runs until you run a cell'
                  : `${f.running.spec.display}: ${STATUS_SAID[f.running.status]}`
              }
            >
              <span class="jn-status-dot" />
              {f.running.spec.display} · {STATUS_SAID[f.running.status]}
            </span>
          </span>
        </div>
        {read.notebook.fault ? (
          <div class="jn-broken">
            The notebook is no JSON: {read.findings[0]?.message}. Open its text in the row of views to repair it.
          </div>
        ) : (
          <div class="jn-body">
            {headings.length ? (
              <nav class="jn-toc" aria-label="Contents">
                {headings.map(heading => (
                  <button
                    key={heading.id + heading.cell.index}
                    type="button"
                    class={'jn-toc-entry d' + heading.depth}
                    onClick={() => {
                      props.pick(cellKey(heading.cell));
                    }}
                  >
                    {heading.text}
                  </button>
                ))}
              </nav>
            ) : null}
            <div
              class="jn-column"
              role={SURFACE}
              aria-label="Cells of the notebook"
              ref={f.column}
              tabIndex={0}
              onClick={event => {
                if (event.target === event.currentTarget) {
                  f.unpick();
                }
              }}
              onContextMenu={event => {
                f.menu(event);
              }}
              onDragOver={over}
              onDrop={drop}
              onDragLeave={left}
            >
              {notebook.cells.map(cellShown)}
              {notebook.cells.length ? null : (
                <div class="jn-hint">
                  The notebook has no cells yet. Add a code or a Markdown cell from the Toolbox, press B, or ask the
                  agent to write one.
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/* runs the entry of a menu by its label, as the buttons of the line of the kernel do what its menu does */
const runEntry = (entries: readonly MenuEntry[], label: string): void => {
  for (const one of entries) {
    if (one && typeof one === 'object' && 'label' in one && one.label === label && !one.disabled) {
      one.action?.();
      return;
    }
  }
};

/* a text coloured as nothing: its lines only */
const PLAIN = { endings: [], words: '', comment: /^(.*)()$/, prose: true };

/* the tool, drawn with this template */
export const view = viewWith({ Notebook, toolboxGroups });
