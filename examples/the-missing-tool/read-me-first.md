# The missing tool

A puzzle cube has 43,252,003,274,489,856,000 positions, and one of them is right. No text editor, spreadsheet or diagram helps you with that, and Plicea had no tool for it either. So this project makes one: the Rubics Cube solver. It is the project of the video "The tool you need doesn't exist. So I made it."

## How it is composed

- **Ideas**: "My cube" is a real cube, written down as 54 letters. "My cube tool" is the mind map that two people made before a line of code was written. It is where the most important wish comes from: not the answer, but being able to do it yourself.
- **Other people's problems**: a composer has a score, a chemist has a molecule, a city has a map. Each opens in a tool made for it.
- **Our own tools**: "Rubics Cube solver" is a tool in the Tool builder. Its page says what the tool is, and its code is in the folder `games-rubics` beside it, with its tests.
- **Cubes**: `first-cube.rubics` is the cube of "My cube", ready to be solved. It is a plain file until you add it as a cube, since nothing here knows what it is yet. The Explorer shows it when you right-click "Cubes" and choose **View As**, **File System**.

## What to try

- Open "Rubics Cube solver" and press **Load**. From then on the New menu of every folder has a Rubics Cube solver. Show "Cubes" as File System, right-click `first-cube.rubics` and choose **Add as Rubics Cube solver**: now it opens as a cube instead of as text.
- Open the cube and press **Solve**, or play one phase or one step from the list at the right. Every step says what you see, which turns to make and why they work. The slider sets the speed, and Stop stops after the turn.
- Drag a layer to turn it, and drag beside the cube to look around it. Undo takes a turn back.
- Look at the same cube in two other ways, with the buttons above it: unfolded, with its six faces beside each other, and as a graph, in which every layer is a circle and every sticker sits where two circles cross. Both turn along with the cube, and a layer turns when you drag one of its stickers.
- Choose **Text**, and type a turn between the quotes of `turns`, such as `R U R' U'`.
- Press **Run Tests** in the Tool builder. One of them scrambles two hundred cubes and checks the solution of each, stage after stage.
- Change something of the tool, such as a sentence in `model/solver/first-layer.ts`, and press **Load Again**.
- Then the real question: what is your cube? Add a Tool builder item for it.

## The file of a cube

There is no established file format for a cube, so the tool has its own, `.rubics`: YAML with four lines. `start` is a solved cube, or the letters of its six faces. `scramble` and `turns` are written in the notation that everybody who solves cubes uses: `U`, `R`, `F`, `D`, `L` and `B` for a quarter turn of a face, with `'` for the other way and `2` for a half turn. `solution` says how many turns of the solution are made.

## What it needs

Loading the tool and running its tests needs Plicea on a computer of your own, and a project you trust, since a tool runs with your rights. The online version shows the page of the tool, its code, the mind map and the three other documents, and `first-cube.rubics` as text. Somebody who joins a cube you share is asked whether to use your tool.

## How it was made

The code of the tool was written with Claude for the video. It solves a cube layer by layer, the way people learn it, in about 150 turns. The shortest solution never needs more than 20, but nobody can explain it. The molecules and the map come from two other examples, "Atlas Platform" and "Still stuck"; the road tolls on the map are those of Stockholm, and "Still stuck" says where they come from. The score is the theme of Beethoven's Ode to Joy, which is in the public domain. Sam and Mila are made up.

This project is not affiliated with, sponsored by or endorsed by Rubik's or its owner. Rubik's Cube is a trademark of its owner.
