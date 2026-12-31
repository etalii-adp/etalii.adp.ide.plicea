/* The icon picker as it is open: every icon of the library by category, with a search and a choice of one category or
   domain, and under them the colors an icon is drawn in where what it is for has one. The Explorer opens it for an item,
   and a tool for a part of its document (host.symbols.pickIcon). How it looks is ide-symbols' (IconPicker). */
import { h } from 'preact';
import type { IconAsked } from '../../../contract/contract';
import { $, raise, redraw } from '../../dom';
import { closePopup, place } from '../../dialogs/popups';
import { IconPicker, type IconPickerProps, iconColors } from '../../symbols';
import { pageStorage } from '../storage';

/* what is asked for an item: a color as well, with the one its kind has and what that kind is called */
interface Picking extends IconAsked {
  readonly colours?: { current: string; usual: string; of: string; choose: (colour: string) => void };
}

/* opens the picker at a point of the page, and tells what was chosen */
export function openIconPicker({ name, current, none, choose, colours }: Picking, at: { x: number; y: number }): void {
  closePopup();
  const { general, byDomain, all: groups, count } = pageStorage().catalogue.icons;
  const all = groups.flatMap(group => group[1]);
  const labelOf = (icon: string): string => all.find(choice => choice.name === icon)?.label ?? icon;
  /* what was searched for, the category or domain the search is kept to, and the icon the pointer is over, by its
     label */
  let query = '';
  let only = '';
  let over: string | null = null;
  const found = (): IconPickerProps['found'] => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return groups
      .filter(([category]) => !only || category === only)
      .map(
        ([category, icons]) =>
          [category, icons.filter(icon => words.every(word => icon.keywords.includes(word)))] as const,
      )
      .filter(([, icons]) => icons.length);
  };
  const chosen = (icon: string): void => {
    closePopup();
    choose(icon);
  };
  /* another search starts at the top of what it finds */
  const searched = (): void => {
    over = null;
    redraw(popup, view());
    $('#ip-list', popup).scrollTop = 0;
  };
  const view = () =>
    h(IconPicker, {
      name,
      none,
      count,
      general,
      domains: byDomain,
      found: found(),
      current,
      colours: colours && { all: iconColors(), ...colours },
      query,
      only,
      note: over ?? (current ? `Current: ${labelOf(current)}` : 'No icon yet'),
      on: {
        search: text => {
          query = text.trim();
          searched();
        },
        only: category => {
          only = category;
          searched();
        },
        over: label => {
          if (label !== over) {
            over = label;
            redraw(popup, view());
          }
        },
        first: () => {
          const first = found()[0]?.[1][0];
          if (first) {
            chosen(first.name);
          }
        },
        choose: chosen,
        colour: colour => {
          closePopup();
          colours?.choose(colour);
        },
      },
    });
  const popup: HTMLElement = raise(view());
  place(popup, at.x, at.y);
  $('#ip-q', popup).focus();
}
