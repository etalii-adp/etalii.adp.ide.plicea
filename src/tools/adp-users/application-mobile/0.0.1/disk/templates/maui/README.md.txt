# Tasks app

The app of the tasks for iOS and Android, in [.NET MAUI](https://learn.microsoft.com/dotnet/maui). It shows them, adds one, finishes one and removes one, by asking the Tasks service.

## Run it

It needs the [.NET SDK](https://dotnet.microsoft.com/download) 10 with the MAUI workload, and an Android emulator, or a Mac with Xcode for iOS. The first line installs the workload, and is needed once. Start the service first, as its own README says, and then:

```
dotnet workload install maui
dotnet build Tasks.Mobile -t:Run -f net10.0-android
```

On a Mac, `-f net10.0-ios` starts it in the iOS simulator. In Visual Studio, open `Tasks.Mobile.slnx`, choose a device and press F5.

It asks the service at port {{api}} of this computer, as `MauiProgram.cs` says. A phone reaches this computer only by its address in your network, so put that there, and let the service listen to the network.

Test it with `dotnet test Tasks.Mobile.Tests`, which needs neither the workload nor a device.

## Where things are

| Project | Holds |
| --- | --- |
| `Tasks.Mobile` | The app: where it starts, and its page. |
| `Tasks.Mobile.Core` | What a task is, the calls to the service, and what the page shows and does. It knows nothing of screens. |
| `Tasks.Mobile.Tests` | The tests of the core. |
