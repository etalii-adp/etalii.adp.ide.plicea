/* The theme, font size and density chosen in the IDE's settings. They are a person's own settings, kept across the
   pages by the storage (storage/local.ts). */
import { personal, type Personal, type SizeVar, type Theme } from '../../storage/local';

const sizeVars: readonly SizeVar[] = ['--fs', '--row'];

/* What the other levels of the Settings dialog set of these, where a project is open (ide/dialogs/layered.ts): the host
   instance's under the person's own, and the workspace's and the project's over it. */
let layered: { below: Personal; above: Personal } = { below: {}, above: {} };
/* Sets the preferences that lie below and above the person's own, and applies them all. */
export function layerPrefs(below: Personal, above: Personal): void {
  layered = { below, above };
  applyPrefs();
}
/* what is set of them, without what is left to the default */
const setOf = (prefs: Personal): Personal =>
  Object.fromEntries(Object.entries(prefs).filter(([, value]) => value !== undefined && value !== null)) as Personal;

/* Puts the preferences on the page, the layer above winning over the person's own and those over the layer below:
   the theme, the sizes and the rest. */
export function applyPrefs(): void {
  const root = document.documentElement;
  const prefs = { ...setOf(layered.below), ...setOf(personal.get()), ...setOf(layered.above) };
  if (prefs.theme) {
    root.dataset.theme = prefs.theme;
  } else {
    delete root.dataset.theme;
  }
  for (const sizeVar of sizeVars) {
    const value = prefs[sizeVar];
    if (value) {
      root.style.setProperty(sizeVar, value);
    } else {
      root.style.removeProperty(sizeVar);
    }
  }
}
/* null follows the system */
export function setTheme(theme: Theme | null): void {
  personal.set({ theme });
  applyPrefs();
}
/* Sets a size of the page as the person's own preference, and applies it. */
export function setVar(name: SizeVar, value: string): void {
  personal.set({ [name]: value });
  applyPrefs();
}
