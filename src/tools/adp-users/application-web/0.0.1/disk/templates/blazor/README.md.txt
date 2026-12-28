# Tasks web client

The page of the tasks, in [Blazor](https://learn.microsoft.com/aspnet/core/blazor), rendered on the server. It shows them, adds one, finishes one and removes one, by asking the Tasks service.

## Run it

It needs the [.NET SDK](https://dotnet.microsoft.com/download) 10. Start the service first, as its own README says, and then:

```
dotnet run --project Tasks.Web
```

The page is at http://localhost:5173. It asks the service at http://localhost:{{api}}, as `TasksUrl` in `appsettings.json` says.

Test it with `dotnet test`.

## Where things are

| File | Holds |
| --- | --- |
| `Tasks.Web/Components/Pages/Home.razor` | The page: what it shows, and what happens when somebody presses a button. |
| `Tasks.Web/TasksClient.cs` | What a task is, and the calls to the service. |
| `Tasks.Web/wwwroot/styles.css` | The look, light and dark. |
| `Tasks.Web.Tests` | The tests of the client. |
