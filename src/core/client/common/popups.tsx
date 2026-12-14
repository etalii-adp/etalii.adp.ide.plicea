/* What menus, toasts and dialogs look like, and what a click in one of them does. */
import type { ComponentChild, VNode } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { hit } from './dom';
import { ico, menuIcon } from './symbols';

/* the icon before a line of a menu: its own, or the one its label calls for (menu-icons.ts); a choice has none */
const leadOf = (item: MenuItem) => {
  const icon = item.icon ?? menuIcon(item.label, item.checked !== undefined);
  return icon ? ico(icon) : '';
};
import type { MenuEntry, MenuItem } from './menus';

/* one line of a menu; a line with a submenu shows it while it is open */
export const MenuLine = ({
  item,
  open,
  toggle,
  choose,
}: {
  item: MenuItem;
  open: boolean;
  toggle: () => void;
  choose: (item: MenuItem) => void;
}): VNode => {
  const disabled = !!item.disabled;
  const why = typeof item.disabled === 'string' ? item.disabled : null;
  /* the submenu that is read once the menu shows (MenuItem.later) */
  const [came, setCame] = useState<MenuEntry[] | null>(null);
  useEffect(() => {
    if (!item.later || disabled) return;
    let shown = true;
    item.later().then(
      entries => {
        if (shown && entries.some(Boolean)) setCame(entries);
      },
      () => undefined,
    );
    return () => {
      shown = false;
    };
  }, [item, disabled]);
  const submenu = (item.submenu ?? came) && !disabled ? (item.submenu ?? came) : null;
  return (
    <button
      class={
        'mi' +
        (disabled ? ' dis' : '') +
        (open ? ' open' : '') +
        (item.primary ? ' primary' : '') +
        (item.sub ? ' two' : '')
      }
      role="menuitem"
      title={why ?? undefined}
      data-k={item.id}
      style={item.depth ? { paddingLeft: 8 + item.depth * 16 + 'px' } : undefined}
      onClick={event => {
        /* a click in the submenu is not a click on the line that holds it */
        if (submenu && hit(event, '.menu') !== event.currentTarget.parentElement) return;
        event.stopPropagation();
        if (submenu) toggle();
        else if (!disabled) choose(item);
      }}
    >
      <span class="lead">{item.checked ? ico('check') : leadOf(item)}</span>
      {item.sub ? (
        <span class="mi-two">
          <span>{item.label}</span>
          <small>{item.sub}</small>
        </span>
      ) : (
        <span>{item.label}</span>
      )}
      {/* the shortcut of a line stays at its end where the line is out of use too; why it is, is then its title */}
      {item.shortcut ? (
        <kbd>{item.shortcut}</kbd>
      ) : why ? (
        <span class="why">{why}</span>
      ) : item.hint ? (
        <span class="mi-hint">{item.hint}</span>
      ) : (
        ''
      )}
      {submenu ? ico('chev', 'more') : ''}
      {submenu ? <Menu items={submenu} choose={choose} /> : ''}
    </button>
  );
};

/* a menu: lines, headings and separators; one submenu is open at a time */
export const Menu = ({ items, choose }: { items: readonly MenuEntry[]; choose: (item: MenuItem) => void }): VNode => {
  const [open, setOpen] = useState(-1);
  return (
    <div class="menu" role="menu">
      {items.map((item, i) =>
        !item ? (
          ''
        ) : item === '-' ? (
          <div class="msep"></div>
        ) : 'heading' in item ? (
          <div class="mhead">{item.heading}</div>
        ) : (
          <MenuLine item={item} open={open === i} toggle={() => setOpen(open === i ? -1 : i)} choose={choose} />
        ),
      )}
    </div>
  );
};

/* a short message at the bottom of the page, with one action when there is one */
export const Toast = ({ message, action, act }: { message: string; action?: string; act: () => void }): VNode => (
  <div class="toast" role="status">
    <span>{message}</span>
    {action ? <button onClick={act}>{action}</button> : ''}
  </div>
);

/* A notice that stays until it is closed, as IntelliJ's balloon of a notification ("Git is not installed", with
   "Download and Install" and "Configure"): a title, what is wrong, and what can be done about it. */
export const Notice = ({
  title,
  text,
  actions,
  close,
}: {
  title: string;
  text: string;
  actions: readonly { label: string; act: () => void }[];
  close: () => void;
}): VNode => (
  <div class="notice" role="alert">
    <div class="notice-head">
      <b>{title}</b>
      <button type="button" class="ib notice-close" title="Close" aria-label="Close" onClick={close}>
        ✕
      </button>
    </div>
    <p>{text}</p>
    {actions.length ? (
      <div class="notice-actions">
        {actions.map(action => (
          <button type="button" onClick={action.act}>
            {action.label}
          </button>
        ))}
      </div>
    ) : (
      ''
    )}
  </div>
);

/* a dialog with a form around its body */
/* where a resizable dialog keeps the size its person chose */
export interface KeptSize {
  get(): { width: number; height: number } | null;
  set(size: { width: number; height: number }): void;
}
export const Dialog = ({
  title,
  body,
  ok,
  leave,
  cancel,
  confirm,
  other,
  more,
  disabled,
  wide,
  sizeKept,
}: {
  title: string;
  body: ComponentChild;
  ok: string;
  /* what the button that leaves it says */
  leave: string;
  cancel: () => void;
  confirm: () => void;
  /* another way out of it, where it has one: a button apart from the two */
  other?: { label: string; act: () => void };
  /* what is under the arrow beside the button that confirms, where it has more than one way to */
  more?: readonly { label: string; why?: string; act: () => void }[];
  /* there is nothing to confirm */
  disabled?: boolean;
  /* a dialog with two parts beside each other */
  wide?: boolean;
  /* the dialog can be resized, from its size as it opens as the least, and the size chosen is kept in this browser under this name */
  sizeKept?: KeptSize;
}): VNode => {
  const [open, setOpen] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    const element = form.current;
    if (!sizeKept || !element) return;
    /* the size it opens at is the least; from then on the content fills what the person drags it to */
    const least = element.getBoundingClientRect();
    element.style.minWidth = `${least.width}px`;
    element.style.minHeight = `${least.height}px`;
    element.style.height = `${least.height}px`;
    element.classList.add('sized');
    const kept = sizeKept.get();
    if (kept) {
      element.style.width = `${Math.max(kept.width, least.width)}px`;
      element.style.height = `${Math.max(kept.height, least.height)}px`;
    }
    const watch = new ResizeObserver(() => {
      /* a dialog taken out of the page is not resized */
      if (!element.isConnected) return;
      const now = element.getBoundingClientRect();
      if (!now.width || !now.height) return;
      sizeKept.set({ width: Math.round(now.width), height: Math.round(now.height) });
    });
    /* the opening size is not a choice: observe once the first layout is done */
    const start = setTimeout(() => watch.observe(element), 0);
    return () => {
      clearTimeout(start);
      watch.disconnect();
    };
  }, []);
  return (
    <div class="veil">
      <form
        ref={form}
        class={'dlg' + (wide ? ' wide' : '') + (sizeKept ? ' sizable' : '')}
        onSubmit={event => {
          event.preventDefault();
          if (!disabled) confirm();
        }}
      >
        <h2>{title}</h2>
        {body}
        <div class="acts">
          {other ? (
            <button type="button" class="btn oth" data-o="" onClick={other.act}>
              {other.label}
            </button>
          ) : (
            ''
          )}
          <button type="button" class="btn" data-x="" onClick={cancel}>
            {leave}
          </button>
          <button class={'btn pri' + (more ? ' split' : '')} disabled={disabled}>
            {ok}
          </button>
          {more ? (
            <span class="more">
              <button
                type="button"
                class="btn pri arrow"
                data-m=""
                aria-label={`More ways to ${ok.toLowerCase()}`}
                aria-expanded={open}
                disabled={disabled}
                onClick={() => setOpen(!open)}
              >
                {ico('chev')}
              </button>
              {open ? (
                <div class="menu" role="menu">
                  {more.map(one => (
                    <button
                      type="button"
                      class={'mi' + (one.why ? ' dis' : '')}
                      role="menuitem"
                      title={one.why}
                      onClick={() => {
                        setOpen(false);
                        if (!one.why) one.act();
                      }}
                    >
                      <span class="lead">{leadOf({ label: one.label })}</span>
                      <span>{one.label}</span>
                      {one.why ? <span class="why">{one.why}</span> : ''}
                    </button>
                  ))}
                </div>
              ) : (
                ''
              )}
            </span>
          ) : (
            ''
          )}
        </div>
      </form>
    </div>
  );
};
