/* What the rich views of the text documents share (etalii.adp spec 107, research R4 and R5): a document drawn as its
   blocks, in which a person types where they read, and the bar of formats above it. A tool says how its text is made
   of blocks, what each block shows, and how a block is written back (RichFormat); everything else is here, and names
   no tool.

   A block is an element of its own whose content is drawn from the block's text, and drawn again only when that text
   changes. Typing changes the element; when a change of a block ends (700 ms without a key, leaving the block, a key
   or button of the bar), what the element shows is read back as ShownNodes, the tool writes the block's new text, and
   the document is written as one change, which is one step of Undo. What the browser holds of a block a person is
   typing in is never drawn over by the change it made. */
import { Component, h, type ComponentChild, type VNode } from 'preact';
import { Carets } from '../together/carets.tsx';
import { PresenceRow } from '../../presence.tsx';
import { Steady } from '../surface.tsx';
import { BAR, type BlockProps, MANY, type RichBlock, type RichProps, useBlock } from './rich';
import { useRichText } from './rich/use-rich-text';
import { present } from '../../../../../platform/present';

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
