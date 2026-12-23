# Reading collector

Collects the readings of smart meters from the head-end system, the system the meters deliver to, and drops them as files where the ingestion of the Atlas Platform picks them up.

A meter does not always deliver on time, or at all. The collector therefore remembers what it collected, in a SQLite database: it looks back a few hours at every run for readings that came late, fills a short gap with an estimate that is marked as one, replaces the estimate once the real reading arrives, and hands over only what is new or changed.

## Try it

No head-end system is needed. The demonstration starts a simulated one and collects a day from it, hour by hour:

```
uv sync
uv run reading-collector demo
```

The files it writes are in `collected/demo/landing`. The meters, their readings and their faults are made up.

## Run it against a head-end system

| Setting | What it is | When it is not set |
| --- | --- | --- |
| `COLLECTOR_HEAD_END_URL` | The address of the head-end system | Required |
| `COLLECTOR_HEAD_END_TOKEN` | The token it asks for | Required |
| `COLLECTOR_LANDING_PATH` | The folder the files are dropped in | `collected/landing` |
| `COLLECTOR_DATABASE` | The file the collector remembers in | `collected/readings.db` |
| `COLLECTOR_LOOKBACK_HOURS` | How far back a run looks for late readings | 6 |
| `COLLECTOR_LONGEST_ESTIMATE_HOURS` | The longest gap that is estimated | 2 |

They are read from the environment, or from a file `.env` in the folder the collector is started in.

```
uv run reading-collector collect          # once
uv run reading-collector watch            # every 15 minutes, until it is stopped
uv run reading-collector status           # the last runs, and what is still missing
uv run reading-collector head-end         # a simulated head-end system, to collect from
```

## The code

| Module | What it does |
| --- | --- |
| `readings` | What a reading is, and the stretches of time it is measured in |
| `head_end` | Asks the head-end system, page by page, and tries again when it is busy |
| `validation` | Refuses what the Meter reading schema would refuse |
| `gaps` | Finds what is missing, and estimates it where that is sound |
| `store` | Remembers readings, refusals and runs |
| `landing_zone` | Writes the files the ingestion picks up |
| `collector` | One run, from question to file |
| `report` | What the commands print |
| `simulator` | A head-end system with made-up meters, over HTTP |

`uv run pytest` runs the tests, `uv run mypy` checks the types.
