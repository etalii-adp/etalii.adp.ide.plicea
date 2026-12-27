# Tasks app

The app of the tasks for Android, in [Kotlin](https://kotlinlang.org) with Jetpack Compose. It shows them, adds one, finishes one and removes one, by asking the Tasks service.

## Run it

It needs [Android Studio](https://developer.android.com/studio). Start the service first, as its own README says, open this folder in Android Studio, wait until it has read the project, choose an emulator and press Run.

It asks the service at port {{api}} of this computer, which an emulator calls 10.0.2.2, as `MainActivity.kt` says. A phone reaches this computer only by its address in your network, so put that there, and let the service listen to the network.

Test it with Run Tests on the folder `core`, or with `gradle :core:test`.

## Where things are

| Module | Holds |
| --- | --- |
| `app` | The app: where it starts, its screen, and what the screen knows. |
| `core` | What a task is, and the calls to the service. It knows nothing of Android. |
