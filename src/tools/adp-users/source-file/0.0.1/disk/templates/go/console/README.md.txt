# Task tool

A command-line tool that keeps a list of tasks in a file.

```
go run . add "Call the plumber" -due 2030-05-01
go run . list
go run . done 1
```

It needs [Go](https://go.dev/dl) 1.25 or later. The tasks are in `tasks.json` in the folder it runs in; `-file` names another. Test it with `go test ./...`, and make a program of it with `go build`.

`internal/tasks` holds the list, its rules and its file, and `internal/commands` the commands. A new command is a function there and its line in `all`.
