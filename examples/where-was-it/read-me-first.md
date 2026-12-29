# Where was it

Three in the morning, and you find the best view in the whole game. The next day you have no idea where it was. There are maps with thousands of pins, and not one of them is yours. So this project makes the tool that was missing: Leonida Scout, a map of your own that finds a place back from what you saw there. It is the project of the video "I lost the best view in GTA 6. So I built the tool to find it."

## How it is composed

- **Notes**: "What I remember" is what was typed at three in the morning. "My map tool" is the mind map that was made before a line of code was written. It is where the two wishes come from that shape the tool: it has to know whether you saw something yourself or only heard about it, and you have to be able to ask what you can see from a place.
- **Our own tools**: "Leonida Scout" is a tool in the Tool builder. Its page says what the tool is, and its code is in the folder `games-leonida` beside it, with its tests.
- **Maps**: `my-leonida.leonida` is the map of the video. It is a plain file until you add it as a map, since nothing here knows what it is yet. The Explorer shows it when you right-click "Maps" and choose **View As**, **File System**.

## What to try

- Open "Leonida Scout" and press **Load**. From then on the New menu of every folder has a Leonida Scout, under Maps and places. Show "Maps" as File System, right-click `my-leonida.leonida` and choose **Add as Leonida Scout**: now it opens as a map instead of as text.
- Press the button that unfolds the map into its heights, and drag the dial to look around. Every height is one number at one spot, and the ground rises around it.
- Take **Height** from the Toolbox and click the map, then type how many meters. Undo takes it back.
- Take a kind of place from the Toolbox and click where it is. In Properties you say what it is called, how many stars it gets, when it is there, and how sure you are: a solid border is what you saw yourself, a dashed one is what somebody told you.
- Ask the map something in the box above it. A word finds places by their name and note. Clues narrow it down: `kind:wildlife`, `when:night`, `sure:heard`, `stars>3`, `height>200`, `near:Frog<3` (within three kilometers of a place whose name has "Frog" in it) and `sees:"The lighthouse"` (from where you can see it). With clues about the ground, the map lights up every patch where all of them are true. **Keep Question** keeps it with the map.
- Take **Route**, click the places you want to go along and choose how you travel. Under the map you see how high the way goes. A boat stays on the water, so by boat there is no way up the mountain.
- Choose **Text** to see the file: plain YAML that you can read, change and share.
- Press **Run Tests** in the Tool builder. One of them checks that a boat never goes over land, which is the mistake the agent made in the video.
- Then the real question: what is the tool that you are missing? Add a Tool builder item for it.

## The file of a map

A map is a `.leonida` file: YAML with the land as rough outlines, the regions as a name at a spot, and then what you add yourself, which is heights, places, routes and questions. A spot is two numbers on the map's own grid, from 0 to 1000 going east and from 0 to 1250 going south, and has nothing to do with real geography. `wide` says how many kilometers the whole map is across, and every distance and travel time follows from that guess.

## What it needs

Loading the tool and running its tests needs Plicea on a computer of your own, and a project you trust, since a tool runs with your rights. The online version shows the page of the tool, its code, the notes and the mind map, and `my-leonida.leonida` as text. Somebody who joins a map you share is asked whether to use your tool.

## How it was made

The code of the tool was written with Claude for the video. The island is our own rough sketch. Only the names of the six regions come from what the game's maker has published; every outline, height, place, route and distance here is made up for the story, and none of it is a fact about the game. Sam and Mila are made up.

This is an unofficial fan project. It is not affiliated with, sponsored by or endorsed by Rockstar Games or Take-Two Interactive. Grand Theft Auto and the names of its places are trademarks of their owners. It holds no footage, artwork or map of the game.
