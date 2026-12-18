/* What a new structural formula starts with: an empty file of CML, which the Toolbox fills with atoms, rings, groups
   and whole molecules. */
export const starter = (): string =>
  '<?xml version="1.0" encoding="UTF-8"?>\n<cml xmlns="http://www.xml-cml.org/schema">\n</cml>\n';
