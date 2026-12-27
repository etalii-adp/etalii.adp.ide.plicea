# Tasks service

An API that keeps tasks: what has to be done, by when, and whether it is done.

| Project | Holds |
| --- | --- |
| `packages/tasks-domain` | What a task is and the rules it keeps. It knows nothing of HTTP or a database. |
| `packages/tasks-service` | The endpoints, with FastAPI, and where the tasks are kept. |

## Run it

It needs [uv](https://docs.astral.sh/uv), which brings Python where it is not there.

```
uv run tasks-service
```

It answers at http://localhost:{{port-python}}/api/tasks, shows its endpoints at http://localhost:{{port-python}}/docs, and keeps the tasks in memory, so they are gone when it stops.

{{#postgres|sqlserver|mongodb}}
Start the database as its README in the Data area says, and run the service with the address in `database.env`:

```
uv run --env-file database.env tasks-service
```

{{/}}
Test it with `uv run pytest`.

## Make it yours

Rename the task to what your service is about, change its rules in `tasks_domain` and the tests that hold them, and the endpoints and the store follow.
