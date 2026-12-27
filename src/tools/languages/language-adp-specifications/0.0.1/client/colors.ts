/* The colors of the specifications and definitions of ADP tools in the text editor: these are JSON, and have the colors
   IntelliJ IDEA gives that (library-color-schemes). */
import { colorsFor, jsonColors } from '../../../../libraries/library-color-schemes/0.0.1/client/public';
import { named } from '../tool';

export const colors = colorsFor(
  jsonColors(
    named.name,
    `{
  // a line comment
  "disl": "0.9",
  /* a block comment */
  "diagram": { "id": "meters", "label": "Meters\\n" },
  "elements": [{ "id": "meter", "width": 120, "resizable": true }],
  "pattern": "\\d+",
  "extends": null,
  "kind": other
}`,
  ),
);
