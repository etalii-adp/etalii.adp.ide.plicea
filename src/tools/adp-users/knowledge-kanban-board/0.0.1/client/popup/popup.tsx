/* The popup an item is opened in: its title, where it is, who does it, its tags, its color, where it leads and its whole
   description, which reads as Markdown and is typed by pressing on it. It shows the item as it is at every moment, also
   while somebody else changes it, and is as large as its corner is dragged to. */
import { type VNode, createPortal } from 'preact';
import { Dropdown, Leads, pressKeys, useWritten } from '../../../../../../core/client/portal/tool/kit';
import { Markdown } from '../../../../../base/library-markdown/0.0.1/client/public';
import { isColor } from '../../disk/values';
import { type Item, columnOf, laneOf, peopleOf } from '../../format/board';
import { moveItems, rename, setColor, setSaid, setTags } from '../../format/operations';
import type { Drawing } from '../drawing';
import { SWATCHES } from '../sheets';
import { isBeside, useDescribed, usePopup } from './popup';

/* a text of the item, typed in one line */
const Field = ({
  label,
  value,
  hint,
  keep,
  locked,
  list,
}: {
  label: string;
  value: string;
  hint: string;
  keep: (text: string) => Promise<void>;
  locked: boolean;
  list?: string;
}): VNode => {
  const written = useWritten(value, keep);
  return (
    <label class="kb-field">
      <span>{label}</span>
      <input
        class="in"
        value={written.text}
        placeholder={hint}
        disabled={locked}
        list={list}
        autocomplete="off"
        onInput={event => {
          written.typing(event.currentTarget.value);
        }}
        onBlur={written.done}
        onKeyDown={event => {
          if (event.key === 'Enter') {
            event.currentTarget.blur();
          } else if (event.key === 'Escape') {
            written.leave();
          }
        }}
      />
    </label>
  );
};
const Title = ({ of: { shown }, item }: { of: Drawing; item: Item }): VNode => {
  const written = useWritten(item.title, text =>
    shown.change(d => {
      rename(d, item.id, text);
    }, item.id),
  );
  return (
    <textarea
      class="in kb-heading"
      rows={1}
      aria-label="Title"
      value={written.text}
      disabled={shown.locked}
      onInput={event => {
        written.typing(event.currentTarget.value);
      }}
      onBlur={written.done}
      onKeyDown={event => {
        if (event.key === 'Enter') {
          event.preventDefault();
          event.currentTarget.blur();
        } else if (event.key === 'Escape') {
          written.leave();
        }
      }}
    />
  );
};
const Description = ({ of, item }: { of: Drawing; item: Item }): VNode => {
  const { written, tree, typing, type, done, leave, field, tick } = useDescribed(of, item);
  const { locked } = of.shown;
  if (typing) {
    return (
      <textarea
        class="in kb-writing"
        ref={field}
        aria-label="Description, in Markdown"
        placeholder="What it is about, in Markdown"
        value={written.text}
        onInput={event => {
          written.typing(event.currentTarget.value);
        }}
        onBlur={done}
        onKeyDown={event => {
          if (event.key === 'Escape') {
            /* which leaves the text, and not the popup */
            event.preventDefault();
            leave();
          } else if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
            event.currentTarget.blur();
          }
        }}
      />
    );
  }
  return (
    <div
      class={`kb-reading${locked ? '' : ' open'}`}
      role={locked ? undefined : 'button'}
      tabIndex={locked ? undefined : 0}
      aria-label={locked ? undefined : 'Description. Press Enter to write it'}
      title={locked ? undefined : 'Click to write'}
      onClick={event => {
        if (!(event.target as Element).closest('a, input') && !getSelection()?.toString()) {
          type();
        }
      }}
      onKeyDown={event => {
        if (event.target === event.currentTarget) {
          pressKeys(type)(event);
        }
      }}
    >
      {written.text.trim() ? (
        <Markdown
          tree={tree}
          follow={address => {
            if (/^(https?|mailto):/i.test(address)) {
              window.open(address, '_blank', 'noopener');
            }
          }}
          tick={locked ? undefined : tick}
        />
      ) : (
        <p class="kb-none">{locked ? 'No description.' : 'Describe it here, in Markdown.'}</p>
      )}
    </div>
  );
};

const Details = ({ of, item }: { of: Drawing; item: Item }): VNode => {
  const { shown, state } = of;
  const { change, locked, host } = shown;
  const { doc } = state;
  if (!doc) {
    return <div />;
  }
  const me = host.shell.me();
  const people = [...new Set([...(me ? [me] : []), ...peopleOf(doc)])];
  const lane = laneOf(doc, item)?.id;
  const column = columnOf(doc, item)?.id ?? '';
  const leads = shown.named(item.link);
  const move = (to: { column: string; lane?: string | undefined }): void => {
    void change(d => {
      moveItems(d, [item.id], to);
    }, item.id);
  };
  return (
    <div class="kb-opened">
      <Title of={of} item={item} />
      <div class="kb-fields">
        <label class="kb-field">
          <span>Column</span>
          <Dropdown
            value={column}
            disabled={locked}
            onChange={event => {
              move({ column: event.currentTarget.value, lane });
            }}
          >
            {doc.columns.map(one => (
              <option key={one.id} value={one.id}>
                {one.name}
              </option>
            ))}
          </Dropdown>
        </label>
        {doc.lanes.length ? (
          <label class="kb-field">
            <span>Swimlane</span>
            <Dropdown
              value={lane ?? ''}
              disabled={locked}
              onChange={event => {
                move({ column, lane: event.currentTarget.value || undefined });
              }}
            >
              <option value="">None</option>
              {doc.lanes.map(one => (
                <option key={one.id} value={one.id}>
                  {one.name}
                </option>
              ))}
            </Dropdown>
          </label>
        ) : (
          ''
        )}
        <Field
          label="Assigned to"
          value={item.assignee ?? ''}
          hint="Nobody"
          list="kb-people"
          locked={locked}
          keep={text =>
            change(d => {
              setSaid(d, item.id, 'assignee', text);
            }, item.id)
          }
        />
        <datalist id="kb-people">
          {people.map(name => (
            <option key={name} value={name} />
          ))}
        </datalist>
        <Field
          label="Tags"
          value={(item.tags ?? []).join(', ')}
          hint="With a comma between two"
          locked={locked}
          keep={text =>
            change(d => {
              setTags(d, item.id, text.split(','));
            }, item.id)
          }
        />
        <label class="kb-field">
          <span>Color</span>
          <Dropdown
            value={item.color ?? ''}
            disabled={locked}
            onChange={event => {
              const color = event.currentTarget.value;
              void change(d => {
                setColor(d, item.id, isColor(color) ? color : '');
              }, item.id);
            }}
          >
            {SWATCHES.map(([name, label]) => (
              <option key={name} value={name}>
                {label}
              </option>
            ))}
          </Dropdown>
        </label>
        {leads ? (
          <div class="kb-field">
            <span>Leads to</span>
            <Leads
              host={host}
              to={leads}
              open={to => {
                state.open(null);
                shown.open(to);
              }}
            />
          </div>
        ) : (
          ''
        )}
      </div>
      <Description of={of} item={item} />
    </div>
  );
};

export const ItemPopup = ({ of, item }: { of: Drawing; item: Item }): VNode => {
  const popup = usePopup();
  const close = (): void => {
    popup.current?.close();
  };
  /* in the body, so that the keys of the board do nothing to it while somebody types here */
  return createPortal(
    <dialog
      class="kb-popup"
      ref={popup}
      aria-label={item.title}
      onClose={() => {
        of.state.open(null);
      }}
      onPointerDown={event => {
        if (isBeside(event)) {
          close();
        }
      }}
    >
      <div class="kb-sheet">
        <button type="button" class="ib kb-close" title="Close" aria-label="Close" onClick={close}>
          ✕
        </button>
        <Details of={of} item={item} />
      </div>
    </dialog>,
    document.body,
  );
};
