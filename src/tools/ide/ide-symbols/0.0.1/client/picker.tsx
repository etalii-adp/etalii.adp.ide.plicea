/* The icon picker, as it looks: what the Explorer's Change Icon opens for an item and a tool for a part of its document
   (src/core/client/portal/ide/tree/icon-picking.ts, which keeps what was searched and tells what was chosen). It is the IDE's symbols' (ide-symbols), beside the
   icon set it offers. */
import type { VNode } from 'preact';
import { Dropdown, hit, type IconGroup } from '../../../../../core/client/portal/tool/kit';
import { capital } from '../../../../../core/storage/text';
import type { IconPickerProps } from '../../../../../core/client/portal/symbols';
import { ico } from './icon.tsx';

const Categories = ({ groups }: { groups: readonly IconGroup[] }): VNode => (
  <>
    {groups.map(([category]) => (
      <option>{category}</option>
    ))}
  </>
);

/* The colors an icon is drawn in; the usual one is said to be that. */
const Colors = ({ of }: { of: NonNullable<IconPickerProps['colours']> }): VNode => (
  <>
    <div class="msep"></div>
    <div class="ip-colors" role="group" aria-label="Color of the icon">
      <span>Color</span>
      {of.all.map(one => {
        const label = capital(one) + (one === of.usual ? `, the default for ${of.of}` : '');
        return (
          <button class={'ib' + (one === of.current ? ' on' : '')} data-colour={one} title={label} aria-label={label}>
            <i class={'c-' + one}></i>
          </button>
        );
      })}
    </div>
  </>
);

/* The icon picker: search, a choice of one category or domain, the icons that were found category by
   category, the colors an icon is drawn in where one is chosen, and the way back to no icon of its own. note is the line
   under the icons: the icon the pointer is over, or the current one. */
export const IconPicker = ({
  name,
  none,
  count,
  general,
  domains,
  found,
  current,
  colours,
  query,
  only,
  note,
  on,
}: IconPickerProps): VNode => (
  <div
    class="menu ipick"
    role="presentation"
    onClick={event => {
      const button = hit(event, '[data-ic]');
      const swatch = hit(event, '[data-colour]');
      if (button) {
        on.choose(button.dataset.ic ?? '');
      } else if (swatch) {
        on.colour(swatch.dataset.colour ?? '');
      }
    }}
  >
    <div class="mhead">{`Icon for ${name}`}</div>
    <div class="ip-top">
      <input
        class="in"
        id="ip-q"
        placeholder={`Search ${count} icons`}
        aria-label="Search icons"
        autocomplete="off"
        onInput={event => {
          on.search(event.currentTarget.value);
        }}
        onKeyDown={event => {
          if (event.key === 'Enter') {
            on.first();
          }
        }}
      />
      <Dropdown
        id="ip-cat"
        aria-label="Category or domain"
        onChange={event => {
          on.only(event.currentTarget.value);
        }}
      >
        <option value="">All categories</option>
        <optgroup label="General">
          <Categories groups={general} />
        </optgroup>
        <optgroup label="Domains">
          <Categories groups={domains} />
        </optgroup>
      </Dropdown>
    </div>
    <div
      class="ip-list"
      id="ip-list"
      onMouseOver={event => {
        on.over(hit(event, '[data-ic]')?.title ?? null);
      }}
      onMouseLeave={() => {
        on.over(null);
      }}
    >
      {found.length ? (
        found.map(([category, icons]) => (
          <>
            <h6>{category}</h6>
            <div class="icongrid">
              {icons.map(icon => (
                <button
                  class={'ib' + (icon.name === current ? ' on' : '')}
                  data-ic={icon.name}
                  title={icon.label}
                  aria-label={icon.label}
                >
                  {ico(icon.name)}
                </button>
              ))}
            </div>
          </>
        ))
      ) : (
        <div class="hint">{`No icon matches "${query}"${only ? ' in ' + only : ''}.`}</div>
      )}
    </div>
    <div class="ip-foot" id="ip-name">
      {note}
    </div>
    {colours ? <Colors of={colours} /> : null}
    <div class="msep"></div>
    <button class="mi" data-ic="">
      <span class="lead">{ico('reset')}</span>
      {none}
    </button>
  </div>
);
