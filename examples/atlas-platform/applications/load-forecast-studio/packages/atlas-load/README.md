# atlas-load

Forecasts how much electricity a supply area uses, hour by hour, up to a week ahead, and says when that is more than its transformers carry.

| Module | What it holds |
| --- | --- |
| `series` | A series of hours without gaps, read from and written to CSV |
| `calendar` | Working days, Saturdays, Sundays and the public holidays of the Netherlands |
| `weather` | The temperature and the sun, and what they do to heating, cooling and solar panels |
| `area` | The supply areas: who lives and works there, and what their transformers carry |
| `simulation` | A year of weather and load of an area, the same for the same seed |
| `models` | The forecasters: the same hour last week, similar days, a regression on the weather, and a blend |
| `backtest` | How far each forecaster was off, had it been used before |
| `capacity` | The hours over capacity, and how moving the charging of cars brings them back |

```python
from datetime import timedelta
from atlas_load import area_of, forecast, history_of

area = area_of("harbour-east")
history = history_of(area, days=365)
result = forecast(history, hours=48)
print(result.expected.values.max(), "MW at most")
```
