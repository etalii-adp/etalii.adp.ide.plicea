# Charging load at the Atlas depot

`charging-load.csv` holds one week of hourly load, in kW, on the feeder of the depot where Atlas's service vans charge: the vans at the depot's own chargers (`depot_kw`), the public chargers on the same feeder (`public_kw`), and what the depot's solar roof gave back (`solar_kw`). The week runs from Monday 16 November 2026 to Sunday 22 November 2026.

It is data of the Atlas Platform's own story, written for this example and measured nowhere: the notebook `../charging-load-analysis.ipynb` reads it. Like the rest of the example, it is under the Apache License 2.0 of the repository it is part of.
