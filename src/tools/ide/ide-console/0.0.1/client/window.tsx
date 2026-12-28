/* What the Console tool window looks like, as the Run tool window of a JetBrains IDE: the panes beside each other, each
   with a tab for every output, the bar of what can be done with the one that shows, and what it wrote, whose last line
   stays in view. */
import { Component, type VNode } from 'preact';
import { REGION, Tab, TabStrip, useFollowEnd } from '../../../../../core/client/portal/tool/kit';
import { ico } from '../../../ide-symbols/0.0.1/client/public';
import { addressIn, piecesOf, type FileLink } from './lines';
import type { Block, Output, Pane } from './outputs';
import { stateSaid, type Does, type Shows } from './window-shared';

interface BlockShown {
  readonly block: Block;
  readonly output: Output;
  open: Does['open'];
}
/* lines that are drawn together: drawn again only where more were added to them */
class Lines extends Component<BlockShown> {
  override shouldComponentUpdate(next: BlockShown): boolean {
    return next.block !== this.props.block || next.output.place !== this.props.output.place;
  }
  override render({ block, output, open }: BlockShown): VNode {
    const opens = (link: FileLink | undefined): boolean => !!link && !!addressIn(output.place, link.path);
    return (
      <div>
        {block.lines.map((line, at) => (
          <div key={at} class={line.err ? 'con-err' : undefined}>
            {piecesOf(line.text).map(piece => {
              const { link } = piece;
              return link && opens(link) ? (
                <button
                  type="button"
                  class="con-link"
                  title={`Open ${link.path} at line ${link.line}`}
                  onClick={() => {
                    open(output, link);
                  }}
                >
                  {piece.text}
                </button>
              ) : piece.style ? (
                <span class={piece.style}>{piece.text}</span>
              ) : (
                piece.text
              );
            })}
            {line.text ? null : '\n'}
          </div>
        ))}
      </div>
    );
  }
}

const Act = ({
  label,
  icon,
  cls = '',
  on,
  off,
  run,
}: {
  label: string;
  icon: string;
  cls?: string;
  /* whether what it switches is on, where it switches something */
  on?: boolean;
  off?: boolean;
  run: () => void;
}): VNode => (
  <button
    type="button"
    class={'ib' + (on ? ' on' : '')}
    title={label}
    aria-label={label}
    aria-pressed={on}
    disabled={off}
    onClick={run}
  >
    {ico(icon, off ? '' : cls)}
  </button>
);

const Shown = ({ output, does }: { output: Output; does: Shows }): VNode => {
  const end = useFollowEnd<HTMLDivElement>(output.blocks);
  const said = stateSaid(output);
  const running = output.state === 'running';
  return (
    <>
      <div class="con-bar" role="toolbar" aria-label={`Output of ${output.title}`}>
        <Act label="Rerun" icon="reload" cls="c-green" off={running || !output.again} run={() => output.again?.()} />
        <Act label="Stop" icon="stop" cls="c-red" off={!running || !output.stop} run={() => output.stop?.()} />
        <span class="con-state" role="status">
          {said.words}
        </span>
        <Act
          label="Split and Move Right"
          icon="split"
          off={!does.splits(output.tab)}
          run={() => {
            does.split(output.tab);
          }}
        />
        <Act
          label="Pin Tab"
          icon="pin"
          on={output.pinned}
          run={() => {
            does.pin(output.tab);
          }}
        />
        <Act label="Soft-Wrap" icon="wrap" on={does.wraps} run={does.wrap} />
        <Act
          label="Scroll to the End"
          icon="scroll-end"
          run={() => {
            const scroller = end.ref.current;
            if (scroller) {
              scroller.scrollTop = scroller.scrollHeight;
            }
          }}
        />
        <Act
          label="Clear All"
          icon="trash"
          off={!output.blocks.length}
          run={() => {
            does.clear(output.tab);
          }}
        />
      </div>
      <div
        class={'con-lines' + (does.wraps ? ' con-wraps' : '')}
        role={REGION}
        aria-live="polite"
        aria-label={output.title}
        tabIndex={0}
        ref={end.ref}
        onScroll={end.onScroll}
      >
        {output.blocks.map(block => (
          <Lines key={block.at} block={block} output={output} open={does.open} />
        ))}
      </div>
    </>
  );
};

const PaneShown = ({ pane, does }: { pane: Pane; does: Shows }): VNode | null => {
  const output = does.outputs.get(pane.on);
  return (
    <section class="con-pane" aria-label={output?.title}>
      <TabStrip label="Outputs">
        {pane.tabs.map(tab => {
          const one = does.outputs.get(tab);
          if (!one) {
            return null;
          }
          const said = stateSaid(one);
          return (
            <Tab
              key={tab}
              on={tab === pane.on}
              title={`${one.title}: ${said.words}`}
              choose={() => {
                does.choose(tab);
              }}
              close={() => {
                does.close(tab);
              }}
              closes="Close Tab"
              onContextMenu={event => {
                does.menu(event, tab);
              }}
            >
              {ico(one.pinned ? 'pin' : said.icon, one.pinned ? '' : said.colour)}
              <span>{one.title}</span>
            </Tab>
          );
        })}
      </TabStrip>
      {output ? <Shown key={output.tab} output={output} does={does} /> : null}
    </section>
  );
};

/* the window: every pane, or, before anything was written, what will show here */
export const ConsoleWindow = (does: Shows): VNode =>
  does.panes.length ? (
    <div class="con-panes">
      {does.panes.map(pane => (
        <PaneShown key={pane.tabs[0]} pane={pane} does={does} />
      ))}
    </div>
  ) : (
    <div class="hint">
      Nothing was built, tested or run yet. What a build, a run of tests or a program writes shows here, each in a tab
      of its own.
    </div>
  );
