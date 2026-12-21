/* What the template filter-bar.tsx works out without markup: its types, its constants and its helpers. The template
   holds only what is drawn. */

/* a field that is typed in as soon as it shows, all of it selected */
export const typedIn = (field: HTMLInputElement | null): void => {
  if (!field || field.dataset.on) {
    return;
  }
  field.dataset.on = '1';
  field.focus();
  field.select();
};
