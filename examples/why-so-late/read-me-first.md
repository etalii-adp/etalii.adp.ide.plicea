# Why so late

In 2026, a little more than half of the long distance trains of Deutsche Bahn were on time. That is a number, and not an answer. This is the project of the video that unfolds it, and of the short upright one beside it: where are the trains late, why there, and what could help? It ends with questions and not with a verdict.

This is an independent look at public data. It was not made by, for or with Deutsche Bahn.

## How it is composed

The area **Railway 2026** holds its documents in the order the video opens them.

- **First guesses**: a mind map of guesses, to get started.
- **Month by month**: the punctuality Deutsche Bahn publishes, with our own count beside it, and the address of the page.
- **Long distance trains** and **Regional trains**: heat maps of the whole country. The colours of the two maps stand for other shares, as their layers say.
- **Where the minutes go**: the stretches between two stops on which trains lose minutes, or win them back.
- **What is known**: findings of others and one of our own, how we know each, and the address of its source.
- **Why it stays late**: a causal loop diagram of what keeps the trains late, and of what could turn it.
- **One signal box** and **What on time leans on**: two cascading graphs. Click the state of an element to break it or to mend it.
- **Still open**: what we did not find out, and who may know.
- **Map data**: what the maps are drawn from.

## What to try

1. Turn on **The ten most affected** and **Every station** in **Long distance trains**, and click your own station.
2. In **One signal box**, break the signal box. Then mend **A spare train**.
3. In **What on time leans on**, take away one thing on the left at a time. Which one would you never give up?
4. Write your own answers in **Still open**.

## How it was counted

- The arrivals are those of the data set *deutsche-bahn-data* by piebro (https://huggingface.co/datasets/piebro/deutsche-bahn-data, licence CC BY 4.0), collected from the public timetable interface of Deutsche Bahn: January to November 2026, stops in Germany. December was not there yet. We changed it by counting and averaging.
- Long distance trains are the ICE, IC, EC and the like, also of other companies: 2.7 million planned arrivals. All other trains, S-Bahn included: 143 million. Buses and trams are left out.
- Late is six minutes or more after the timetable, as Deutsche Bahn counts it. On the maps a cancelled stop counts as well, and Deutsche Bahn leaves it out of its punctuality.
- Our own count of late trains, without the cancelled ones, comes out two to five points lower than the monthly figure of Deutsche Bahn, and goes up and down with it. So it is used to compare places, and not to correct that figure.
- The heat between the stations is estimated from the stations nearby (75 km for long distance trains, 40 km for regional ones), and it is no measurement of the places in between. Stations with fewer than 700 arrivals (long distance) or 2,500 (regional) are left out.
- A stretch is a straight line between two stops that follow each other, with 1,500 trains or more in a direction. It shows the direction that loses more, and the property other_way has the other one. One stretch, from Würzburg to Kassel, is left out, since its data cannot be right.
- A line that was closed for rebuilding weighs in: Hagen to Cologne was closed from February to July, and Hamburg to Berlin until the middle of June.

## What it is not

The heat map shows where trains are late, and it does not prove why. The loops and the two graphs are thoughts to discuss: their arrows are ours, no measurement, and the evening in **One signal box** is an example and no real one. What is marked **Search result** in **What is known** was read in a search result and not at the source itself.

Positions of the stations: DB InfraGO AG, by way of db-hafas-stations (CC BY 4.0, ODbL). Border of Germany: Natural Earth. Map: © OpenStreetMap contributors.
