/* The popups the help of a language shows, one at a time, and what it is busy with. */

import { type Editing, type Listed, type At, open } from './show-ways';
import { closePopup, place } from '../../../dialogs/popups';
import { HelpSaid } from '../code-help.tsx';
import { raise } from '../../../dom';
import { h, type ComponentChild } from 'preact';
interface HelpState {
  /* the text that had the focus last: what the commands of the Navigate menu are about */
  last: Editing | undefined;
  /* what stands at a place, while it shows */
  said: HTMLElement | undefined;
  listed: Listed | undefined;
  /* the place the pointer rests at, and what waits for it to have rested */
  resting: { readonly field: HTMLTextAreaElement; readonly at: At; timer?: ReturnType<typeof setTimeout> } | undefined;
  /* what was typed by the help itself, which asks for nothing more */
  putting: boolean;
}

/* What the help shows and waits for. */
export const help: HelpState = {
  last: undefined,
  said: undefined,
  listed: undefined,
  resting: undefined,
  putting: false,
};

/* closes what the help shows, and nothing else that may be open */
export function closeHelp(): void {
  if (open(help.said) || open(help.listed?.popup)) {
    closePopup();
  }
  help.said = help.listed = undefined;
}

/* whether another popup than the help's own is open: a menu, which the help does not close */
export const otherPopup = (): boolean =>
  [...document.querySelectorAll('body > .menu')].some(one => one !== help.said && one !== help.listed?.popup);

/* Shows what was found at a place and what is said of it, with the ways to put it right. */
export function say(
  at: At,
  found: Parameters<typeof HelpSaid>[0]['found'],
  text: string,
  ways: Pick<Parameters<typeof HelpSaid>[0], 'fix' | 'more'> = {},
): void {
  closeHelp();
  if (!found.length && !text) {
    return;
  }
  closePopup();
  help.said = raise(h(HelpSaid, { found, text, ...ways }));
  place(help.said, at.x, at.y + 2);
}

/* Lists what can be chosen at a place. */
export function list(
  at: At,
  tab: boolean,
  count: number,
  choose: (index: number) => void,
  drawn: () => ComponentChild,
): void {
  closeHelp();
  closePopup();
  const popup = raise(drawn());
  place(popup, at.x, at.y + 2);
  help.listed = {
    popup,
    count,
    chosen: 0,
    tab,
    choose: index => {
      closeHelp();
      choose(index);
    },
  };
}

/* Goes on by a number of lines in what is listed. */
export function walk(by: number): void {
  if (!help.listed) {
    return;
  }
  help.listed.chosen = (help.listed.chosen + by + help.listed.count) % help.listed.count;
  help.listed.popup.querySelectorAll<HTMLElement>('[data-at]').forEach((line, index) => {
    const on = index === help.listed?.chosen;
    line.classList.toggle('on', on);
    line.setAttribute('aria-selected', String(on));
    if (on) {
      line.scrollIntoView({ block: 'nearest' });
    }
  });
}
