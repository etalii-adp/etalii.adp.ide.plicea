# Tasks app

The app of the tasks for iOS and Android, in [React Native](https://reactnative.dev) with [Expo](https://expo.dev). It shows them, adds one, finishes one and removes one, by asking the Tasks service.

## Run it

It needs [Node.js](https://nodejs.org) 22 or later. Start the service first, as its own README says, and then:

```
npm install
npm start
```

Press `w` to see it in the browser, which needs nothing else, `a` for an Android emulator, or `i` for the iOS simulator on a Mac. On a phone, open the QR code in the Expo Go app.

It asks the service at port {{api}} of this computer. A phone reaches this computer only by its address in your network, so put that in a file `.env.local`, and let the service listen to the network:

```
EXPO_PUBLIC_TASKS_URL=http://192.168.1.20:{{api}}
```

Test it with `npm test`, and check its types with `npm run build`.

## Where things are

| File | Holds |
| --- | --- |
| `App.tsx` | The screen: what it knows, and what happens when somebody presses a button. |
| `src/components/` | The form of a new task, and a row of the list. |
| `src/tasks.ts` | What a task is, and the calls to the service. |
| `src/theme.ts` | The colours, light and dark. |
