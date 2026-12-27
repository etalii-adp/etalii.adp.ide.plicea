# Tasks app

The app of the tasks for iPhone and iPad, in [Swift](https://www.swift.org) with SwiftUI. It shows them, adds one, finishes one and removes one, by asking the Tasks service.

## Run it

It needs a Mac with [Xcode](https://developer.apple.com/xcode) 16 or later. Start the service first, as its own README says, open `Tasks.swiftpm` in Xcode, choose a simulator and press Run.

It asks the service at port {{api}} of this computer, as `TasksApp/TasksApp.swift` says. An iPhone reaches this computer only by its address in your network, so put that there, and let the service listen to the network.

Test it with Test in the Product menu of Xcode.

## Where things are

| Folder | Holds |
| --- | --- |
| `Tasks.swiftpm/TasksApp` | The app: where it starts, its screen, and what the screen knows. |
| `Tasks.swiftpm/TasksCore` | What a task is, and the calls to the service. It knows nothing of screens. |
| `Tasks.swiftpm/TasksCoreTests` | The tests of the core. |
