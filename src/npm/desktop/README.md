# @etalii/adp-plicea-desktop

Plicea, where every context unfolds, as a desktop app: the program of a Plicea workspace on the files of your own git repositories, in a window of its own, for Windows, macOS and Linux.

It needs **Node.js 22 or newer** to start it, and **git 2.38 or newer** (`git --version` says which one you have).

```
npx @etalii/adp-plicea-desktop ~/git/my-repository
```

or, shorter, `npx @etalii/plicea`, which starts this package. Name the folder of a repository you cloned, or nothing to start on the folder the app was started on last, or on your Documents folder, where it lists your projects. The first time, set up the administration portal in the window and then make your own account.

The package depends on Electron, whose program is fetched from Electron's releases the first time the app starts. It is the same app as the installers of the [releases of Plicea](https://github.com/etalii-adp/etalii.adp.ide.plicea/releases), without an installer: it does not update itself, and `npx @etalii/plicea@latest` starts the newest release, `@next` the newest preview.

On Linux, run as root (as in a container), it starts Chromium without its sandbox, which cannot start as root.

More on [plicea.net](https://plicea.net/docs/installation/). Licensed under the Apache License 2.0.
