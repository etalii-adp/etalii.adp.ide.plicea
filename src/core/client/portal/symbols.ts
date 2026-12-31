/* What the page uses of the symbols of the IDE (the system tool ide-symbols, src/tools/ide/ide-symbols/0.0.1/client/): how an
   icon is drawn, the icons a catalogue adds, the icon of a command of a menu, and the icon picker. The core imports no
   tool (etalii.adp spec 116, FR-039, FR-040): each page's entry point hands them at start-up (client/given/symbols.ts), and
   the page draws with what it was handed. */
import type { VNode } from 'preact';
import type { IconGroup } from '../../platform/kind/symbols';

/* what the icon picker asks for: a search, a category or domain to keep to, the icon the pointer is over by its label,
   the first icon that was found, an icon by its name, where no name is no icon of its own, and a color for the
   icon by its name */
export interface IconActions {
  search: (query: string) => void;
  only: (category: string) => void;
  over: (label: string | null) => void;
  first: () => void;
  choose: (icon: string) => void;
  colour: (colour: string) => void;
}
/* what the icon picker is drawn from */
export interface IconPickerProps {
  name: string;
  /* what the choice of no icon is called */
  none: string;
  count: number;
  general: readonly IconGroup[];
  domains: readonly IconGroup[];
  found: readonly IconGroup[];
  current: string;
  /* the colors it can be drawn in, the one it is in, the usual one and what that is usual for; nothing where no color
     is chosen */
  colours: { all: readonly string[]; current: string; usual: string; of: string } | undefined;
  query: string;
  only: string;
  note: string;
  on: IconActions;
}
export interface GivenIcons {
  ico: (name: string, cls?: string) => VNode;
  addIcons: (more: Record<string, string>) => void;
  menuIcon: (label: string, choice: boolean) => string | undefined;
  IconPicker: (props: IconPickerProps) => VNode;
  readonly colours: readonly string[];
}

let given: GivenIcons | undefined;
/* hands the page the symbols; a page's entry point calls it before it draws */
export const provideIcons = (icons: GivenIcons): void => {
  given = icons;
};
const handed = (): GivenIcons => {
  if (!given) {
    throw new Error('The symbols of the IDE were not handed to the page: its entry point gives them first.');
  }
  return given;
};
/* an icon by its name, with the classes that color it */
export const ico = (name: string, cls = ''): VNode => handed().ico(name, cls);
export const addIcons = (more: Record<string, string>): void => {
  handed().addIcons(more);
};
export const menuIcon = (label: string, choice: boolean): string | undefined => handed().menuIcon(label, choice);
export const IconPicker = (props: IconPickerProps): VNode => handed().IconPicker(props);
/* the colors an icon is drawn in, by their names */
export const iconColors = (): readonly string[] => handed().colours;
