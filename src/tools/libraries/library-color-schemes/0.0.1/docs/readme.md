# Color schemes library

The colors of the languages in the text editor of Plicea: the color schemes of IntelliJ IDEA, which the language tools color their files with, and what the settings panel of a language manages them with. It is not placed in a project: the language tools use it.

![The color schemes of a language in its settings panel](library-color-schemes.png)

## What it holds

- The color schemes that come with IntelliJ IDEA: Light and Islands Dark, which a text has unless you choose another, and Classic Light, Dark, Darcula, Darcula Contrast and High contrast.
- How a scheme is worked out: an element of a language looks as the scheme says, or as the scheme it builds on says, or as the element it falls back to, exactly as in IntelliJ IDEA.
- The file format of a color scheme of IntelliJ IDEA (`.icls`), read and written.
- The color schemes in the settings panel of a language, under Settings > Tools.

## What a language tool does with it

A language tool says in its `client/colors.ts` which elements its files have, each with its key in a color scheme and the key it falls back to; how a text falls apart into them (a `TextGrammar`); and a sample that shows each of them. `colorsFor` of `client/public.ts` makes of that how the files look in the text editor (`look` of the tool's `client/client.ts`) and the setting Color scheme of its panel. JSON and YAML, which more languages than one are written in, are described here (`rules.ts`).

## Where the schemes come from

`schemes/schemes.json` holds the schemes as the published sources of IntelliJ IDEA have them, and `schemes/PROVENANCE.md` says which files they are of. `schemes/refresh.mjs` makes both from clones of those sources. The schemes are under the Apache License 2.0, and the colors of the Rust support under the MIT License; both licenses are beside them.
