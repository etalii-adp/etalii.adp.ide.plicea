/** The colours an entry of a calendar can have, each a colour of both themes of the IDE. */
export const COLOURS = ['blue', 'green', 'red', 'yellow', 'purple', 'orange', 'teal', 'muted'] as const;
/** Whether a text is one of them. */
export const isColour = (text: string | undefined): boolean => COLOURS.some(one => one === text);
