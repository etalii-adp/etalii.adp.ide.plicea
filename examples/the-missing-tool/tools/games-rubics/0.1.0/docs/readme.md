# Rubics Cube solver

Shows a cube in 3D, scrambles it and solves it step by step, and explains every step.

## What you can do

- **Scramble** the cube, and see every turn of it.
- **Turn a layer** by dragging it. Drag beside the cube to look around it, and use the wheel to come closer.
- **Solve** it: the whole solution, one phase, one step or one turn. **Stop** at any moment: the layer that turns comes to rest in a whole position.
- **Read** beside the cube what you see at each step, which turns are made and why they work. The steps stand under the phase they belong to: the first layer, the middle layer and the last layer.
- **Change the speed** with the slider, also while the cube turns.
- **Unfold** the cube to see all six faces at once. Turned while it lies open, the stickers slide over it to their new places.
- **Show it as a graph**: every layer is a circle, and every sticker lies where the circles of its two layers cross. Drag a sticker along one of its circles, or the circle itself, to turn that layer. The letters are those of the turns, and the cube turns with it, small, beside the graph.
- **Copy a real cube**: click a sticker and give it its color in the Properties.

## How it is solved

Layer by layer, as most people learn it, with the algorithms they learn: the Righty Alg (R U R' U') for the white corners, the edge inserts for the middle layer, F R U R' U' F' for the yellow cross, Sune for the yellow edges, Niklas for the yellow corners, and the Righty Alg again to turn them. It takes more turns than the shortest solution, and there is a reason for each of them.

## How it is kept

A cube is a `.rubics` file, in readable text (YAML):

```yaml
start: solved
scramble: R U2 F' L
turns: U R'
solution: 12
```

- `start` is the cube before the first turn: the word `solved`, or its six faces (`up`, `right`, `front`, `down`, `left`, `back`), each with nine letters for its colors: U white, R red, F green, D yellow, L orange, B blue.
- `scramble` and `turns` are turns in the usual notation: a letter for a face, `'` for backwards and `2` for half a turn. `turns` are those made by hand after the scramble.
- `solution` is how many turns of the solution are made.

Type a turn in the text, and the cube makes it.
