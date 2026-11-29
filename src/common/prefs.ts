/* The theme, font size and density chosen in the IDE's settings. They are a person's own settings, kept across the
   pages by the storage (storage/local.ts). */
import { personal, type SizeVar, type Theme } from '../storage/local';

const sizeVars: readonly SizeVar[] = ['--fs', '--row'];

export function applyPrefs(): void {
  const root = document.documentElement;
  const prefs = personal.get();
  if (prefs.theme) root.dataset.theme = prefs.theme;
  else delete root.dataset.theme;
  for (const sizeVar of sizeVars) {
    const value = prefs[sizeVar];
    if (value) root.style.setProperty(sizeVar, value);
    else root.style.removeProperty(sizeVar);
  }
}
/* null follows the system */
export function setTheme(theme: Theme | null): void {
  personal.set({ theme });
  applyPrefs();
}
export function setVar(name: SizeVar, value: string): void {
  personal.set({ [name]: value });
  applyPrefs();
}
