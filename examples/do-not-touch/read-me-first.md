# Do not touch

You inherit the program that decides whether a ferry leaves. Five people wrote it, and all five left. One line in it says "DO NOT TOUCH. Ask Walter." Walter left too. This is the project of the video "DO NOT TOUCH. Ask Walter.", as it is at the end of it: the line is gone from the depth check, and the forty centimetres are taken off where they belong.

## How it is composed

- **Tickets**: what a passenger wrote about the 8:10 from Gull Island, the ticket that starts it all.
- **Documentation**: the logbook of the harbour, with the night of 14 November 2019 that explains the line, and what is known of the instruments and of a release.
- **Ferry**: the .NET solution. `Ferry.Harbour` reads the depth and the wind, `Ferry.Timetable` decides what sails and tells who has to know, `Ferry.Tickets` sells and refunds, `Ferry.Service` puts them together, and `Ferry.Tests` holds the xUnit tests.
- **Three canvases** in those projects: "Which gauge answers", with the logbook page of that night beside it, "How a sailing is decided", and "Where the tickets go".

## What to try

- Open **Ferry.Service**, choose **Dependencies**, and set Gauge to radar under **Options**: the harbour of Gull Island measures the water in another way than North Harbour does.
- Open "Which gauge answers" in **Ferry.Harbour** and see where the two gauges meet.
- Open **Ferry**, choose **Tests**, then **Run All**: 13 tests. Take the ` - 0.40m` out of `FloatGauge.cs` and run them again: the Marigold runs aground.
- Ask the agent what a cancelled sailing sets off. One of the answers is a fax.

## What it needs

The solution targets .NET 10, so building, testing and running need the .NET 10 SDK and Plicea on a computer of your own. The tickets, the logbook, the canvases and the code can be read in the online version as well.

## How it was made

The program, its people and the ferries are made up, and were written with Claude for the video. There the project is cloned with a history of 473 commits, which the Git History view plays; this copy starts without it.
