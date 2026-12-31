/* The colors an icon is drawn in, which both sides read: every kind has one of them, and an item can be given another
   (its color in its .adp, the icon picker's swatches, the service's check of a color that is set). Each is a class
   c-<color> of base.css, in both themes. */
export const ICON_COLORS = ['blue', 'green', 'red', 'yellow', 'purple', 'orange', 'teal', 'muted'] as const;
