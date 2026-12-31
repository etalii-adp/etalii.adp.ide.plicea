# Chemistry structural formula

A diagram for structural formulas: molecules drawn as a chemist draws them, as skeletal formulas with their rings, wedges and charges, kept in a file of the Chemical Markup Language.

![The molecules of a battery electrolyte drawn as skeletal formulas](chemistry-structural-formulas.png)

## What you can do

- Draw atoms, bonds, rings and whole groups from the Toolbox: click on the page to place one, click an atom to grow a chain from it, drag from an atom to draw a bond, and click a bond to raise its order.
- Type over an atom or a bond: C, N, O, S, P, F, L (chlorine), B (bromine), I and H set the element, 1, 2 and 3 the order, W and Q a wedge or a hash, + and - the charge.
- Add a whole molecule from a list of common ones, or from its SMILES, laid out as a chemist would.
- See each molecule's formula and molar mass under it, and its exact mass, rings, degree of unsaturation and SMILES in the Properties; change an atom's element, charge, isotope, hydrogens and radical, or a bond's order and stereo there.
- Clean up, flip and turn a molecule, draw its hydrogens or fold them in again, and copy it as SMILES.
- See atoms with more bonds than their element takes, and anything the file says wrong, in the Problems panel.
- Put notes in Markdown beside the formula, from the Toolbox or its menu, in a color of your own. They are kept in the file as comments.
- Let the agent read and draw molecules, and work on a formula together with others through Collaborate.

## Where it got its ideas

The way of drawing follows the structural formula editors chemists know: the element and bond keys of ChemDraw and MarvinSketch, the click-to-grow chains of JChemPaint and Molsketch, the ring and group templates of ACD/ChemSketch, BIOVIA Draw and ChemDoodle, the SMILES of the JME Molecule Editor, and the clean-up of XDrawChem.

## How it is kept

One `.cml` file, as the Chemical Markup Language writes molecules: their atoms with their places in two dimensions, their bonds, and their titles.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
