/* The icon picker of an item, as it looks: what the Explorer's Change Icon opens (src/core/client/common/ide/explorer.ts,
   iconPick, which keeps what was searched and sets what was chosen). It is the IDE's symbols' (ide-symbols), beside the
   icon set it offers. */
import type { VNode } from 'preact';
import { hit, type IconChoice, type IconGroup } from '../../../../core/client/common/tool/kit';
import { capital } from '../../../../core/storage/text';
import { ico } from './icon.tsx';

const Categories = ({ groups }: { groups: readonly IconGroup[] }): VNode => (
  <>
    {groups.map(([category]) => (
      <option>{category}</option>
    ))}
  </>
);

/* what the icon picker asks for: a search, a category or domain to keep to, the icon the pointer is over by its label,
   the first icon that was found, an icon by its name, where no name is the icon of the kind, and a colour for the
   icon by its name */
export interface IconActions {
  search: (query: string) => void;
  only: (category: string) => void;
  over: (label: string | null) => void;
  first: () => void;
  choose: (icon: string) => void;
  colour: (colour: string) => void;
}

/* The icon picker of an item: search, a choice of one category or domain, the icons that were found category by
   category, the colours an icon is drawn in, and the way back to the icon of its kind. note is the line under the
   icons: the icon the pointer is over, or the current one. colour is the colour its icon has now and ofKind the one of
   its kind, which is said at that colour. */
export const IconPicker = ({
  name,
  kind,
  count,
  general,
  domains,
  found,
  current,
  colours,
  colour,
  ofKind,
  query,
  only,
  note,
  on,
}: {
  name: string;
  kind: string;
  count: number;
  general: readonly IconGroup[];
  domains: readonly IconGroup[];
  found: readonly (readonly [category: string, icons: readonly IconChoice[]])[];
  current: string;
  colours: readonly string[];
  colour: string;
  ofKind: string;
  query: string;
  only: string;
  note: string;
  on: IconActions;
}): VNode => (
  <div
    class="menu ipick"
    onClick={event => {
      const button = hit(event, '[data-ic]');
      const swatch = hit(event, '[data-colour]');
      if (button) on.choose(button.dataset.ic ?? '');
      else if (swatch) on.colour(swatch.dataset.colour ?? '');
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
        onInput={event => on.search(event.currentTarget.value)}
        onKeyDown={event => {
          if (event.key === 'Enter') on.first();
        }}
      />
      <select
        class="in"
        id="ip-cat"
        aria-label="Category or domain"
        onChange={event => on.only(event.currentTarget.value)}
      >
        <option value="">All categories</option>
        <optgroup label="General">
          <Categories groups={general} />
        </optgroup>
        <optgroup label="Domains">
          <Categories groups={domains} />
        </optgroup>
      </select>
    </div>
    <div
      class="ip-list"
      id="ip-list"
      onMouseOver={event => on.over(hit(event, '[data-ic]')?.title ?? null)}
      onMouseLeave={() => on.over(null)}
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
    <div class="msep"></div>
    <div class="ip-colours" role="group" aria-label="Colour of the icon">
      <span>Colour</span>
      {colours.map(one => {
        const label = capital(one) + (one === ofKind ? `, the default for ${kind}` : '');
        return (
          <button class={'ib' + (one === colour ? ' on' : '')} data-colour={one} title={label} aria-label={label}>
            <i class={'c-' + one}></i>
          </button>
        );
      })}
    </div>
    <div class="msep"></div>
    <button class="mi" data-ic="">
      <span class="lead">{ico('reset')}</span>
      {`Use the default for ${kind}`}
    </button>
  </div>
);
