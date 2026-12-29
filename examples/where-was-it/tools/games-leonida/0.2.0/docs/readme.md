# Leonida Scout

A map of the world of a game that you fill in yourself. It starts as a flat sketch of a coast with six parts. You say how high the ground is where you know it, put your finds on it, draw routes along them and ask it questions.

It is an unofficial fan tool, not made or endorsed by the makers of any game. It holds no map, picture or data of a game itself: a sketch is drawn by hand, and a base map is a folder of files that you put beside your map, with the credit its makers ask for shown on the map.

## The map

- Take a kind of place from the Toolbox and click the map, or drag it there. Drag a place to move it.
- Take Height from the Toolbox and click where you know how high the ground is. The ground around it rises.
- The button under the dial unfolds the flat map into its heights. Drag the dial to look around, drag with the right button to move the map and turn the wheel to zoom.
- Every place and height says how sure you are: seen it yourself, heard about it, or only a sketch. What is heard is drawn with a dashed border.

## A base map

A map can lie on a base map that others made: the coast, the roads, the buildings and the names of the world of the game, as GeoJSON in the meters of the game. Put its files in a folder beside your map. The Base map button on the map lists the folders it finds there and lays the one you pick under your map, so that all of it shows; "None" takes it away again, and the agent does the same with `set_base`. In the file it reads:

```yaml
wide: 12.4
base: leonida
origin: [-9700, 9600]
```

`origin` is where the north-west corner of the map is in the game, x to the east and y to the north, and `wide` how many kilometers it is wide. A large map comes in parts (`roads-01.geojson`, `roads-02.geojson`); every `.geojson` in the folder is read. Keep a part under 400 kilobytes: a larger one is read on your own computer up to 2 megabytes, but does not reach somebody you share the map with.

- The roads, the water, the beaches and every building are drawn, and stand up as a town at night when the map is unfolded. Zoom in and the names of the streets show.
- Its peaks lift the ground, its towns are parts of the state, and its `attribution` is shown on the map.
- The pointer says where it is in the meters of the game, and the file keeps your places that way, so that a place somebody tells you by its coordinates can be typed in as it is.
- Nothing of the base map can be changed here, and none of it is written into your map: your map holds your finds, heights, routes and questions.

## Routes

Choose Route in the Toolbox, click the places to go along and choose how to travel. A boat stays on the water, and under the map you see how high the route goes. On a base map a car takes the quickest way over the real roads, faster on a highway than in a street, and the route says which roads it goes over. Without one the tool knows no roads: a car goes round what is steep, and it says which way the ground allows.

Fly Along, beside the profile, flies low along the picked route as somebody who goes it sees it. A click on the map or a turn of the wheel ends the flight.

## Questions

Type a word in the field above the map, or clues with a space between them:

| Clue | Finds |
| --- | --- |
| `kind:wildlife` | Places of a kind |
| `in:Grassrivers` | What is in a part |
| `near:"Old pier"<2` | What is within 2 kilometers of a place, or of a street, a town or a peak of the base map |
| `height>300` | Where the ground is higher than 300 meters |
| `sees:"Radio mast"` | Where a place can be seen from |
| `when:night`, `sure:seen`, `stars>3`, `by:Mila` | By when it is there, how sure it is, how good it is and who found it |

A word also finds the streets, towns, peaks and islands of the base map by their names: a click on one goes there. A minus before a clue turns it round. Clues about the ground also light up the part of the map where all of them are true. That is how you find a spot back of which you only remember what you saw.

## The file

A map is a `.leonida` file in YAML. Places are `[x, y]` on the sketch: x goes east from 0 to 1000 and y goes south from 0 to 1430. `wide` says how many kilometers the sketch is wide. A map with an `origin` keeps its places in the meters of the game instead, x to the east and y to the north.
