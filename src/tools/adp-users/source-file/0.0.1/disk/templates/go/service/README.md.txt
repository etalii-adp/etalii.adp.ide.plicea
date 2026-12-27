# Tasks service

An API that keeps tasks: what has to be done, by when, and whether it is done.

| Package | Holds |
| --- | --- |
| `cmd/tasks` | The program: it reads its settings and starts. |
| `internal/task` | What a task is and the rules it keeps. It knows nothing of HTTP or a database. |
| `internal/store` | Where the tasks are kept. |
| `internal/api` | The endpoints. |
| `internal/announce` | Tells the other parts of the solution what happened to a task. |

## Run it

It needs [Go](https://go.dev/dl) 1.25 or later. The first line fetches the packages it uses, and is needed once.

```
go mod tidy
go run ./cmd/tasks
```

It answers at http://localhost:{{port-go}}/api/tasks and keeps the tasks in memory, so they are gone when it stops.

{{#postgres|sqlserver|mongodb}}
Start the database as its README in the Data area says, and name the file with its address:

```
go run ./cmd/tasks -env database.env
```

{{/}}
Test it with `go test ./...`.

## Make it yours

Rename the task to what your service is about, change its rules in `internal/task` and the tests that hold them, and the endpoints and the store follow. The module is called `example.com/tasks` in `go.mod` and in the imports: give it the address of your repository.
