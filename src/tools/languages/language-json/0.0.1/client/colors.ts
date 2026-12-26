/* The colors of the JSON files in the text editor: those of IntelliJ IDEA (library-color-schemes). */
import { colorsFor, jsonColors } from '../../../../libraries/library-color-schemes/0.0.1/client/public';
import { named } from '../tool';

export const colors = colorsFor(
  jsonColors(
    named.name,
    `{
  // a line comment
  "name": "Meter \\u20AC\\n",
  /* a block comment */
  "readings": [12, 3.5, -1e3],
  "path": "C:\\data",
  "active": true,
  "unit": null,
  "kind": other
}`,
  ),
);
