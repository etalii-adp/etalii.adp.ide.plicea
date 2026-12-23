# atlas-forecast

The forecasts of the Load Forecast Studio on the command line.

| Command | What it does |
| --- | --- |
| `atlas-forecast areas` | Lists the supply areas, with what their transformers carry |
| `atlas-forecast forecast meadow-park --hours 48 --flexible 60` | Forecasts an area, with 60 % of the charging free to wait |
| `atlas-forecast backtest old-town` | Says how far each model was off over the last two weeks |
| `atlas-forecast export meadow-park load.csv` | Writes the load of the last days to a CSV file |

`atlas-forecast forecast meadow-park --load load.csv` forecasts from a load of your own: a CSV with a line for each hour, its time and its MW.
