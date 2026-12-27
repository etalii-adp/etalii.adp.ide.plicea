# Shared wheels

A street shares three cargo bikes. A neighbour books one for an hour, the lock on the bike opens only for whoever booked it, and a bike can leave the moment it comes back. This project engineers that as a .NET application, from the first idea to the last test, and it is the project of the video "All tests are green. Would you ship it?".

## How it is composed

- **Design**: the thinking. "What is it about" is a mind map of the nine promises the application makes. "Who asks what" is a knowledge table of the same nine, with who asks for each, whether it speaks REST or gRPC, and where it is kept in the code, proven and drawn. "What happens at noon" is a scribble of the one case that words kept getting wrong. "Requirements" holds the nine as hierarchical requirements; every other part is linked to them.
- **Wheels**: the .NET solution. `Wheels.Shared` is the contract that both sides build on, `Wheels.Backend` offers it over REST and over gRPC, `Wheels.Frontend` is a Blazor page that can speak either, and two projects hold the xUnit tests. "Packages" manages the versions of every project in one place. Each of the three projects has a canvas of its interactions, and the backend and the frontend have a Dependencies view of what their composition hands to whom.
- **Checks**: calls to the running backend, "REST calls" and "gRPC calls", each with the checks its answer has to pass.

## What to try

- Open **Wheels** and choose **Tests**, then **Run All**: 14 tests (21 with their cases), each named after a promise.
- Open **Wheels.Backend**, choose **Dependencies**, and switch Storage between its values: the view shows which classes each choice brings, and warns when one that lives long holds on to one that lives short.
- Run **Wheels.Backend**, then open "REST calls" and "gRPC calls" side by side (Open in Right Split) and send them from top to bottom.
- Right-click a requirement and choose **Link**: it leads to its row, its branch of the mind map and its note in the scribble.

## What it needs

The solution targets .NET 10, so building, testing and running need the .NET 10 SDK and Plicea on a computer of your own. The design, the requirements, the canvases and the code can be read in the online version as well.

## How it was made

The application was written with Claude and built up in Plicea step by step for the video; the mind map, the scribble and the canvas of the shared contract were made by hand. Mila, Noor and the bikes are made up.
