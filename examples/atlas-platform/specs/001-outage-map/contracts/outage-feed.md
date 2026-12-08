# Contract: the outage feed

The page reads `GET /views/outages/current`, which answers a GeoJSON feature collection. Each feature has:

| Property | Meaning |
| --- | --- |
| `id` | the outage's number |
| `expectedEnd` | when power is expected back, in ISO 8601 |
| `customers` | how many connections are affected |
