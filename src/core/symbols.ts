/* What the core uses of the symbols of the IDE (the system tool ide-symbols, src/tools/ide/ide-symbols/0.0.1/) on the side of
   the service and of the form on disk: the colours an icon is drawn in, and the icon set the catalogue offers the icon
   picker. The core imports no tool (etalii.adp spec 116, FR-039, FR-040): an entry point hands them at start-up, through
   the modules that give it the tools (tools-given.ts, icons-given.ts, client/given/symbols.ts), and the core reads what it was handed. */
/* a group of the icon set: its category or domain, and the icons in it by their names, labels and search words (as
   storage/views.ts has it, which this module is below) */
export type IconGroup = readonly [
  category: string,
  icons: ReadonlyArray<{ name: string; label: string; keywords: string }>,
];

/* the icon set the catalogue offers: the drawing of each icon by its name, how many there are, and its groups, the
   general categories first and then the domains */
export interface IconLibrary {
  readonly drawings: Readonly<Record<string, string>>;
  readonly count: number;
  readonly groups: readonly IconGroup[];
  readonly general: number;
}
export interface GivenSymbols {
  readonly colours: readonly string[];
  readonly library?: IconLibrary | undefined;
}

let given: GivenSymbols | undefined;
/* hands the core the symbols; an entry point calls it before anything is read */
export const provideSymbols = (symbols: GivenSymbols): void => {
  given = { ...given, ...symbols, library: symbols.library ?? given?.library };
};
const handed = (): GivenSymbols => {
  if (!given) {
    throw new Error('The symbols of the IDE were not handed to the core: its entry point gives them first.');
  }
  return given;
};
/* the colours an icon is drawn in, by their names */
export const iconColours = (): readonly string[] => handed().colours;
/* the icon set the catalogue offers; none where an entry point handed only the colours */
export const iconLibrary = (): IconLibrary => handed().library ?? { drawings: {}, count: 0, groups: [], general: 0 };
