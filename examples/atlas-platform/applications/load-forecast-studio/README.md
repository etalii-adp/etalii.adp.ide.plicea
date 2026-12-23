# Load Forecast Studio

Forecasts how much electricity each supply area of Atlas uses, hour by hour, up to a week ahead, says when that is more than its transformers carry, and plans the charging of cars around it.

| Part | What it is |
| --- | --- |
| `packages/atlas-load` | The library: the series, the weather, the forecasters, their backtest and the plan of the capacity |
| `applications/forecast-studio` | The web application operators look at |
| `applications/forecast-cli` | The same forecasts on the command line, for a script or a nightly job |

The three are one uv workspace: `uv sync --all-packages` installs them with their tests, and `uv run atlas-forecast-studio` starts the web application. In Plicea, press Install on the solution, then Run.

The areas are made up, and their load and weather are simulated, the same for the same seed. `atlas-forecast forecast <area> --load <file>` forecasts from a load of your own.
