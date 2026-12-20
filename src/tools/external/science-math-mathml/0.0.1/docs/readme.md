# MathML Math Notation Designer

A designer for mathematics as it is written on paper: formulas typed in two dimensions on cards placed freely on an infinite canvas, derivations aligned on their equals signs, branches and frames, all kept in one file of MathML.

![A derivation of the quadratic formula, with its cases branching from the discriminant](science-math-mathml.png)

## What you can do

- Click a formula and type: `/` makes a fraction of what is before it, `^` and `_` a superscript and a subscript, `(` `[` `{` and `|` fences that close themselves, and `\` a command by its name (`\alpha`, `\sum`, `\int`, `\matrix`), completed as you type. Words such as `sin`, `sqrt` and `pi` turn into what they are, `<=`, `!=` and `->` into their signs, and Tab goes to the next empty place.
- Press Enter for the next step of a derivation: it starts with the relation of the step before, and the steps line up on it. Shift+Enter starts a branch from the step, for cases; Ctrl+Enter a new card below.
- Write why each step holds beside it ("subtract 6", "by (2)"); a label of another card in it is a link to that card. Number cards, label them, mark them as definitions, and see the definition and every use of the name at the caret.
- Put cards anywhere on the canvas, move them, put them in titled frames that collapse, fold a long term under a name, and show a card as linear text or as its expression tree.
- Pick templates and signs from the Toolbox, change how a part looks (its variant, colour, size, an operator's spacing, a table's lines) in the Properties, and copy a formula as LaTeX or MathML.
- See what is wrong in the file, a name defined twice, a placeholder left empty, in the Problems panel.
- Let the agent read the sheet and write derivations step by step, and work on a sheet together with others through Collaborate.

## Where it got its ideas

The typing follows the formula editors mathematicians use: the structural typing of MathQuill and MathLive, the linear format of Word's UnicodeMath, the commands and their completion of LyX and TeXmacs, and the derivation chains and canvas of Graspable Math.

## How it is kept

One `.mml` file of MathML. The cards are the rows of a table in one `math` element, each card's steps a table of its own aligned on their relation, and where a card stands on the canvas is kept in attributes that every other reader of MathML passes over, so the file shows as a readable list of formulas anywhere. A file of plain MathML from another program opens as one card.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
