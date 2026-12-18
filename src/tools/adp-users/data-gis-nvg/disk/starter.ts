/* What new NATO Vector Graphics data starts with: an empty overlay of NVG 2.0.2, which a person draws on. */
export const newExampleFile = (): string =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<nvg xmlns="https://tide.act.nato.int/schemas/2012/10/nvg" version="2.0.2">\n</nvg>\n`;

/* what a new one starts with where the agent adds it: an empty overlay either way */
export const newEmptyFile = newExampleFile;
