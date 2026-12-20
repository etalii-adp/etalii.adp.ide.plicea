# OSM Overpass

Lets the agent query OpenStreetMap through the Overpass API. It shows nothing and keeps no document: it gives the agent one function, `overpass_query`, which is the only way the agent queries Overpass data.

![The settings of OSM Overpass: its endpoints, in the order they are tried, and its User-Agent](osm-overpass-settings.png)

## What it does

- The agent sends an Overpass QL query, and gets back what the Overpass API answered, as JSON, XML or CSV, as the query asks.
- The endpoints are asked from the top of the list. Where one cannot be reached, is busy, fails or runs out of time, the next one is asked, so the agent is told of an error only when none of them answers.
- A query that an endpoint refuses as wrong is told to the agent at once, with what the endpoint said, since every endpoint would refuse it.
- A large answer is cut short, and the agent is told how to narrow its query.

## Settings

Open **Settings > Tools** and the row **OSM Overpass**.

- **Overpass endpoints**: the endpoints, in the order they are tried. Add one with **Add**, move it up or down with the arrows, and remove it with ✕. Each has its address (an https address, as `https://overpass-api.de/api/interpreter`), parameters added to that address (`name=value`, joined by `&`), and a token, sent as a bearer token, for an endpoint that needs one. A token is kept by Plicea for you or for the host instance and is never shown again. Only you or the host instance list endpoints, never a project or a workspace.
- **User-Agent**: what the endpoints are told the program asking them is called. The Overpass instances ask every program to say who it is.

It comes with four endpoints that serve the whole planet:

1. `https://overpass-api.de/api/interpreter`, the main instance, run by FOSSGIS
2. `https://overpass.private.coffee/api/interpreter`, run by Private.coffee
3. `https://maps.mail.ru/osm/tools/overpass/api/interpreter`, run by VK Maps
4. `https://overpass.openstreetmap.ru/api/interpreter`, run by the Russian OpenStreetMap community

Switch the row off to stop offering the agent its function.

The online version of Plicea reaches no network for its tools, so there the agent is told that Overpass can be asked from the Plicea program alone.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
