# Where was it

Three in the morning, and you find the best view in the whole game. The next day you have no idea where it was. There are maps with thousands of pins, and not one of them is yours. Players have mapped every street of the game, and that map does not know your view either. So this project makes the tool that was missing: Leonida Scout, which lays your own finds on the map the players made and finds a place back from what you saw there. It is the project of the video "Every street in GTA 6 is on the map. My best view isn't. So I built this."

## How it is composed

- **Notes**: "What I remember" is what was typed at three in the morning. "My map tool" is the mind map that was made before a line of code was written. It is where the two wishes come from that shape the tool: it has to know whether you saw something yourself or only heard about it, and you have to be able to ask what you can see from a place.
- **Our own tools**: "Leonida Scout" is a tool in the Tool builder. Its page says what the tool is, and its code is in the folder `games-leonida` beside it, with its tests.
- **Maps**: `my-leonida.leonida` is the map of the video: the finds, the heights, the route and the question, in the meters of the game. The map of the players that lies under it in the video is not in this project; "The map of the players" below says how to put it there. Without it your finds stand on an empty plane, and everything except the streets works.
- The file is a plain file until you add it as a map, since nothing here knows what it is yet. The Explorer shows it when you right-click "Maps" and choose **View As**, **File System**.

## What to try

- Open "Leonida Scout" and press **Load**. From then on the New menu of every folder has a Leonida Scout, under Maps and places. Show "Maps" as File System, right-click `my-leonida.leonida` and choose **Add as Leonida Scout**: now it opens as a map instead of as text.
- Press the button that unfolds the map into its heights, and drag the dial to look around. Every height is one number at one spot, and the ground rises around it. With the map of the players under it, the buildings stand up and the city lights up at night.
- Take **Height** from the Toolbox and click the map, then type how many meters. Undo takes it back.
- Take a kind of place from the Toolbox and click where it is. In Properties you say what it is called, how many stars it gets, when it is there, and how sure you are: a solid border is what you saw yourself, a dashed one is what somebody told you.
- Ask the map something in the box above it. A word finds places by their name and note. Clues narrow it down: `kind:wildlife`, `when:night`, `sure:heard`, `stars>3`, `height>200`, `near:Frog<3` (within three kilometers of a place whose name has "Frog" in it) and `sees:"The lighthouse"` (from where you can see it). With clues about the ground, the map lights up every patch where all of them are true. **Keep Question** keeps it with the map.
- Take **Route**, click the places you want to go along and choose how you travel. Under the map you see how high the way goes. With the map of the players under it, a car follows the real roads and the route names them, a boat follows the coast and the rivers, and **Fly Along** flies you over the route.
- Type the name of a street or a neighbourhood in the box above the map to go there.
- Choose **Text** to see the file: plain YAML that you can read, change and share.
- Press **Run Tests** in the Tool builder. One of them checks that a boat never goes over land, which is the mistake the agent made in the video.
- Then the real question: what is the tool that you are missing? Add a Tool builder item for it.

## The file of a map

A map is a `.leonida` file: YAML with what you add yourself, which is heights, places, routes and questions. A spot is two numbers in the meters of the game, x to the east and y to the north. `base` names the folder beside the map that holds the map of the players, `origin` is the north-west corner of the map and `wide` how many kilometers it is across.

## The map of the players

The streets, buildings, coast and names in the video are from OpenGTAMap, a map of the game's world that its players draw together, in the way of OpenStreetMap. Its data is theirs, under the Open Database License 1.0, and is not part of this project. To lay it under your map:

- Get the GeoJSON of the map from [OpenGTAMap](https://github.com/mKenfenheuer/opengtamap).
- Make a folder `leonida` in "Maps", beside `my-leonida.leonida`, and put the files in it. Every `.geojson` in the folder is read. The data as it comes is far too large in one piece: a file over 2 megabytes is not read. Keep each file under 400 kilobytes, by spreading the roads, buildings and areas over several files (`roads-01.geojson`, `roads-02.geojson`): a larger one does not reach somebody you share the map with.
- Open the map and choose the folder with **Base map**. The file already names it, as `base: "leonida"`.

Whoever shows the map says where it is from: © OpenGTAMap contributors.

## What it needs

Loading the tool and running its tests needs Plicea on a computer of your own, and a project you trust, since a tool runs with your rights. The online version shows the page of the tool, its code, the notes and the mind map, and `my-leonida.leonida` as text. Somebody who joins a map you share is asked whether to use your tool.

## How it was made

The code of the tool was written with Claude for the video. The finds, the heights, the route and the question in the map are made up for the story, and none of them is a fact about the game. The streets and names in the video are the work of the contributors of OpenGTAMap. Sam and Mila are made up.

This is an unofficial fan project. It is not affiliated with, sponsored by or endorsed by Rockstar Games or Take-Two Interactive. Grand Theft Auto and the names of its places are trademarks of their owners. It holds no footage or artwork of the game.
