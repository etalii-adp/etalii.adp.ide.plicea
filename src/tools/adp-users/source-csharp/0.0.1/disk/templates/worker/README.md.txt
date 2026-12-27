# Reminders

A worker: it has no address of its own. Every ten seconds it asks the Tasks service which tasks are late, and reminds of each once a day.

## Run it

It needs the [.NET 10 SDK](https://dotnet.microsoft.com/download). Start the service first, as its own README says, and then:

```
dotnet run --project Reminders.Worker
```

It asks the service at http://localhost:{{api}}; the variable `TASKS_URL` names another.

{{#kafka|rabbitmq}}
It also says what happened to a task the moment the service tells it. For that both need messaging: start it as its README in the Messaging area says, and set `MESSAGING_URL` for the service and for the worker.

{{/}}
Test it with `dotnet test`.

## Make it yours

`Reminders.Worker/TaskReminder.cs` decides what is late and what is said of it, and `Reminders.Worker/MessageListener.cs` hears what happened. Do there what your solution has to do.
