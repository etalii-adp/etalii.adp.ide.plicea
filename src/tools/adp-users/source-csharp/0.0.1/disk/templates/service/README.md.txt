# Tasks service

An API that keeps tasks: what has to be done, by when, and whether it is done.

| Project | Holds |
| --- | --- |
| `Tasks.Domain` | What a task is and the rules it keeps. It knows nothing of HTTP or a database. |
| `Tasks.Api` | The endpoints, and where the tasks are kept. |
| `Tasks.Tests` | Tests of the rules and of the endpoints. |

## Run it

It needs the [.NET 10 SDK](https://dotnet.microsoft.com/download).

```
dotnet run --project Tasks.Api
```

It answers at http://localhost:{{port-csharp}}/api/tasks and keeps the tasks in memory, so they are gone when it stops.

{{#postgres|sqlserver|mongodb}}
Start the database as its README in the Data area says, and run the service with the launch profile that uses it:

{{/}}
{{#postgres}}
```
dotnet run --project Tasks.Api --launch-profile PostgreSQL
```
{{/}}
{{#sqlserver}}
```
dotnet run --project Tasks.Api --launch-profile "SQL Server"
```
{{/}}
{{#mongodb}}
```
dotnet run --project Tasks.Api --launch-profile MongoDB
```
{{/}}

Test it with `dotnet test`.

## Make it yours

Rename `TaskItem` to what your service is about, change its rules and the tests that hold them, and the endpoints and the store follow.
