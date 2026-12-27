/* What the rich views of the text documents share (etalii.adp spec 107, research R4 and R5): a document drawn as its
   blocks, in which a person types where they read, and the bar of formats above it. A tool says how its text is made
   of blocks, what each block shows, and how a block is written back (RichFormat); everything else is here, and names
   no tool.

   A block is an element of its own whose content is drawn from the block's text, and drawn again only when that text
   changes. Typing changes the element; when a change of a block ends (700 ms without a key, leaving the block, a key
   or button of the bar), what the element shows is read back as ShownNodes, the tool writes the block's new text, and
   the document is written as one change, which is one step of Undo. What the browser holds of a block a person is
   typing in is never drawn over by the change it made. */
import type { RefObject } from 'preact';
import { Component, h, render, type ComponentChild, type VNode } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { Carets } from './carets.tsx';
import { PresenceRow } from '../presence.tsx';
import { safeHtml } from './safe-html';
import { Steady } from './shared.tsx';
import {
  type ShownNode,
  type RichBlock,
  type RichProps,
  PICTURE,
  caretIn,
  putCaret,
  MANY,
  type BlockProps,
  pictured,
  typing,
  drawnOf,
  BAR,
} from './rich';
import { useRichText } from './rich/use-rich-text';
import { present, nonZero } from '../../../../platform/present';

/* the elements a shown node is drawn as */
function drawn(node: ShownNode): ComponentChild {
  if (node.tag === '#text') {
    return node.text ?? '';
  }
  if (node.tag === '#keep') {
    const kind = node.attrs['data-k'];
    /* a comment is kept and not shown */
    if (kind === 'comment') {
      return h('span', { class: 'rich-keep', hidden: true, contentEditable: 'false', ...node.attrs });
    }
    const block = (kind === 'html' && (node.text ?? '').includes('\n')) || kind === 'block';
    const inner = kind === 'html' || kind === 'htmlInline' || kind === 'block' ? safeHtml(node.text ?? '') : node.text;
    return h(block ? 'div' : 'span', { class: 'rich-keep', contentEditable: 'false', ...node.attrs }, inner);
  }
  if (node.tag === 'img') {
    const address = node.attrs['data-h'] ?? '';
    /* a picture in the document is shown at once; one that is a file of the project once it is read (pictured) */
    return PICTURE.test(address)
      ? h('img', { ...node.attrs, src: address, contentEditable: 'false' })
      : h('span', { class: 'rich-alt', ...node.attrs }, node.attrs.alt || address);
  }
  if (node.tag === 'li' && node.attrs['data-c'] !== undefined) {
    return h(
      'li',
      { ...node.attrs, class: 'rich-task' },
      h('input', { type: 'checkbox', checked: node.attrs['data-c'] === 'x', contentEditable: 'false', tabIndex: -1 }),
      ...node.children.map(child => drawn(child)),
    );
  }
  if (node.tag === 'a') {
    const { ['data-h']: address = '', ...rest } = node.attrs;
    return h('a', { ...rest, 'data-h': address, title: address }, ...node.children.map(child => drawn(child)));
  }
  return h(node.tag, node.attrs, ...node.children.map(child => drawn(child)));
}

function Block(props: BlockProps): VNode {
  const { index, editable, type, extra, element } = useBlock(props);

  return (
    <div class="rich-block-row">
      <div
        ref={element}
        class={'rich-block' + (editable ? '' : ' rich-fixed')}
        data-b={index}
        data-type={type}
        contentEditable={editable ? 'true' : 'false'}
        spellcheck={editable}
        title={editable ? undefined : 'This part is changed in the Text view'}
      />
      {extra}
    </div>
  );
}

/* what Block shows and what its events do, worked out before it is drawn */
export function useBlock({ index, source, nodes, editable, type, picture, extra, again }: BlockProps): {
  index: number;
  editable: boolean;
  type: string;
  extra: ComponentChild;
  element: RefObject<HTMLDivElement | null>;
} {
  const element = useRef<HTMLDivElement>(null);
  const drawnFrom = useRef<string | null>(null);
  const drawnAgain = useRef(0);
  useLayoutEffect(() => {
    const at = element.current;
    const asked = !!again && again !== drawnAgain.current;
    if (!at || (drawnFrom.current === source && !asked)) {
      return;
    }
    /* a block a person is typing in keeps what they typed; it is drawn anew once they leave it */
    if (typing.has(at) && drawnFrom.current !== null) {
      return;
    }
    const caret = at.contains(document.activeElement) || document.activeElement === at ? caretIn(at) : null;
    render(null, at);
    at.textContent = '';
    render(h('div', { class: 'rich-in' }, ...nodes().map(node => drawn(node))), at);
    if (picture) {
      pictured(at, picture);
    }
    drawnFrom.current = source;
    drawnAgain.current = nonZero(again) ?? drawnAgain.current;
    drawnOf.set(at, source);
    if (caret) {
      putCaret(at, caret.from, caret.to);
    }
  });
  return { index, editable, type, extra, element };
}

/* A block drawn again only where what it shows may have changed: a document of thousands of blocks is drawn a stretch
   at a time, and the blocks drawn before are not gone through again each time (SC-004). Its nodes are read only where
   its source changed, so a new function for them is no change. */
class KeptBlock extends Component<BlockProps> {
  override shouldComponentUpdate(next: BlockProps): boolean {
    const was = this.props;
    return (
      next.index !== was.index ||
      next.source !== was.source ||
      next.editable !== was.editable ||
      next.type !== was.type ||
      next.picture !== was.picture ||
      next.extra !== was.extra ||
      next.again !== was.again
    );
  }
  override render(): ComponentChild {
    return h(Block, this.props);
  }
}

/* A text that is edited in place with its formatting, block by block. */
export function RichText<B extends RichBlock>(props: RichProps<B>): VNode {
  const {
    text,
    format,
    together,
    shared,
    locked,
    others,
    blocks,
    drawn,
    again,
    root,
    onInput,
    mark,
    form,
    onKeyDown,
    onClick,
    onFocusOut,
    onContextMenu,
    onPaste,
  } = useRichText(props);

  return (
    <div class={'tool rich' + (props.className ? ' ' + props.className : '')}>
      {/* the bar of formats stays where it is while the document area tweens, over the document as the controls of a
         canvas are */}
      <Steady>
        {locked ? (
          <div class="rich-head rich-locked">{locked}</div>
        ) : (
          <div class="rich-head rich-bar" role="toolbar" aria-label="Formats">
            {BAR.filter(button => !button.form || format.forms.includes(button.form)).map(button => (
              <button
                key={button.label}
                type="button"
                class={'rich-button rich-' + (button.mark ?? button.form)}
                title={`${button.label} (${button.keys})`}
                aria-label={button.label}
                onMouseDown={event => {
                  event.preventDefault();
                }}
                onClick={() => {
                  button.mark ? mark(button.mark) : form(present(button.form, 'button.form'));
                }}
              >
                {button.icon}
              </button>
            ))}
          </div>
        )}
      </Steady>
      <div class="scroll">
        <article
          ref={root}
          class={blocks.length > MANY ? 'prose rich-doc rich-many' : 'prose rich-doc'}
          style={props.width ? `max-width:${props.width}px` : undefined}
          onInput={onInput}
          onKeyDown={onKeyDown}
          onClick={onClick}
          onFocusOut={onFocusOut}
          onPaste={onPaste}
          onContextMenu={onContextMenu}
        >
          {blocks.slice(0, drawn).map((block, index) => (
            <KeptBlock
              key={index}
              index={index}
              source={text.slice(block.start, block.end)}
              nodes={() => format.shown(block, text)}
              editable={block.editable && !locked}
              type={block.type}
              picture={props.picture}
              again={again.index === index ? again.times : 0}
              extra={
                others.length || props.extra ? (
                  <>
                    {props.extra?.(index)}
                    {others.length ? <Carets index={index} others={others} /> : null}
                  </>
                ) : undefined
              }
            />
          ))}
        </article>
      </div>
      {shared ? <PresenceRow presence={shared} follow={id => together?.follow(id)} /> : null}
    </div>
  );
}
