# OpenMath Designer

A designer for mathematics by what it means: formulas typed as they are written on paper, kept as OpenMath, the standard that says what each symbol of a formula is by its content dictionary. Formulas lie on cards placed freely on an infinite canvas, as derivations aligned on their relation signs, with branches, definitions and frames, all in one file of OpenMath.

![Losses on a feeder: a derivation with its reasons, a branch at a power factor of 1, and the energy over a day](science-math-openmath.png)

## What you can do

- Click a formula and type: `/` makes a fraction of what is before it, `^` and `_` a power and a subscript, `(` `[` `{` and `|` fences that close themselves, and `\` a symbol of the content dictionaries by its name (`\gcd`, `\forall`, `\int`, `\binomial`), completed as you type. What you type is read into what it means as you type it: `x+1` is the sum of a variable and a number, `sin` is the sine of the dictionary transc1, and Tab goes to the next empty place.
- Press Enter for the next step of a derivation: it starts with the relation of the step before, and the steps line up on it. Shift+Enter starts a branch from the step, Ctrl+Enter a new card below. Give each step its relation (equals, at most, implies and so on) and the reason it holds; the label of another card in a reason is a link to that card.
- Take a part of a formula out as a definition of its own under a name, and put it back where it is used. Rename a variable in a step, and give a term an attribution such as its type.
- Pick any symbol of the content dictionaries from the Toolbox, grouped by subject: arithmetic, relations, logic, sets, calculus, linear algebra and more. Select a part of a formula to see in the Properties what it means: its symbol, its dictionary, its role, its arguments and its description.
- Show a card as notation, as Popcorn (the linear syntax of OpenMath) or as its OpenMath, and copy a formula as Popcorn, OpenMath, its JSON encoding, Content MathML or LaTeX.
- See what is wrong in the file in the Problems panel: a symbol a dictionary does not have, an application with the wrong number of arguments, a reference to nothing, a variable bound twice, a place still empty.
- Let the agent read the sheet, find symbols by a word, and write derivations step by step in Popcorn, and label, number and frame its cards, and work on a sheet together with others through Collaborate.

## Where it got its ideas

The typing is that of the MathML designer, after the formula editors mathematicians use (MathQuill, MathLive, Word's UnicodeMath, LyX and TeXmacs). What is typed is read into its meaning with the notation of the content dictionaries, as the semantic editors of computer algebra and the OpenMath tools of the SCIEnce project do, and Popcorn is the linear syntax the OpenMath Society describes for writing OpenMath by hand.

## How it is kept

One `.omt` file of OpenMath in its XML encoding, the extension the OpenMath package of GAP uses. The sheet is one object: a list of cards, each card a list of its steps. Where a card stands, its label and the relation and reason of each step are attributions of the designer's own content dictionary, `plicea_sheet1`, so every other reader of OpenMath reads a list of formulas. A file of OpenMath from another program, one object or several, opens as one card for each. The official content dictionaries of the OpenMath Society come with the designer, unchanged.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
