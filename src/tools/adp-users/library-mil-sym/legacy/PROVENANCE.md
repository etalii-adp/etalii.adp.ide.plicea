# Letter codes to numeric codes

Esri's table of what each letter code of 15 characters of MIL-STD-2525B (change 2) and MIL-STD-2525C is in MIL-STD-2525D, taken unchanged from [Esri/joint-military-symbology-xml](https://github.com/Esri/joint-military-symbology-xml) at commit `094e7647f0bdd001e42fd2a73ba802c995af20aa`, file `samples/legacy_support/All_ID_Mapping_Latest.csv`, under the Apache License 2.0 of that repository (its `license.txt`), copied beside it as `LICENSE`. The columns are explained in that folder's `README.md`.

| File | SHA-256 |
| --- | --- |
| `All_ID_Mapping_Latest.csv` | `c240011018474f41e6a0d4817552b3c9f08fc0cce312a6063abf51155ab280b6` |
| `LICENSE` | `77a8b761727c75e2167b15bfdf61b2c0bcf8792271228bebe80779106ad00671` |

`table.ts` holds what the table says as the code reads it; `tests/legacy.test.ts` holds it, and both files, to the table and the hashes above.

APP-6B writes a symbol with the same 15 characters as MIL-STD-2525B and C, and APP-6D with the same 20 digits as MIL-STD-2525D, so the table serves APP-6B as well. What it does not do:

- A letter code it has no row for is drawn as the nearest symbol it is a kind of (a function letter at a time from the end), and one with none as a plain marker. Of its 1,929 codes, 1,668 are drawn by mil-sym-ts; the others are symbols of 2525D's first edition that the library's later editions dropped or never had.
- A symbol is drawn with the icon of its APP-6D counterpart, which for a few looks different from the APP-6B icon.
- Codes that exist in APP-6B alone and in no edition of MIL-STD-2525 are not in it.
