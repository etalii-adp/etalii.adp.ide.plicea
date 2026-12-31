/** The colors an entry of a calendar can have, each a color of both themes of the IDE. */
export const COLORS = ['blue', 'green', 'red', 'yellow', 'purple', 'orange', 'teal', 'muted'] as const;
/** Whether a text is one of them. */
export const isColor = (text: string | undefined): boolean => COLORS.some(one => one === text);
