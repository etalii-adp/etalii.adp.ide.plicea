# Tasks app

The app of the tasks for iOS and Android, in [Flutter](https://flutter.dev). It shows them, adds one, finishes one and removes one, by asking the Tasks service.

## Run it

It needs [Flutter](https://docs.flutter.dev/get-started) 3.50 or later. The first line adds the projects of the platforms (`android`, `ios` and `web`), which Flutter makes itself, and is needed once. Start the service first, as its own README says, and then:

```
flutter create . --project-name tasks_app --org com.example --platforms=android,ios,web
flutter run -d chrome --web-port 8081
```

The second line shows it in the browser, at the address the service allows. With an emulator or a phone, `flutter run` asks which.

It asks the service at port {{api}} of this computer. A phone reaches this computer only by its address in your network, so name it, and let the service listen to the network:

```
flutter run --dart-define=TASKS_URL=http://192.168.1.20:{{api}}
```

Test it with `flutter test`, and the package with `dart test` in `packages/tasks_client`.

## Where things are

| File | Holds |
| --- | --- |
| `lib/main.dart` | Where it starts, its colours, and where the service is. |
| `lib/tasks_screen.dart` | The screen: what it knows, and what happens when somebody presses a button. |
| `packages/tasks_client` | What a task is, and the calls to the service. It knows nothing of screens. |
