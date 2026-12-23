# Load Forecast Studio

A web application that shows operators the load to come of every supply area, and lets them plan the charging of cars around the capacity of its transformers.

Run `atlas-forecast-studio` and open the address it prints. `--port 8080` takes another port, and `--open` opens the browser.

| Page | What it shows |
| --- | --- |
| Overview | Every area with its next two days, and whether they fit |
| An area | The forecast with its band and the capacity, for the hours, the model and the share of flexible charging you choose |
| Models | How far each model was off in an area over the last two weeks |

`/api/areas` and `/api/areas/<id>/forecast` give the same numbers as JSON.
