# Plicea as a desktop app

The program of a real workspace (`src/service/` with `src/core/service/workspace/`, built as `dist/workspace/adp-workspace.mjs`) in a window of its own: an Electron app that starts the program with its own Node.js on a folder of the computer, reads where the program says it is and what its start code is, and opens that page in its window. The program is the one `npm run service` starts, and `npm run application` starts this app on a clone, unchanged: it keeps its data in the same folders, has the same accounts and asks for the same start code.

## Using it

Install it from the release of a version (Releases of this repository): `Plicea-<version>-win-x64.exe` on Windows, `Plicea-<version>-mac-arm64.dmg` (Apple silicon) or `-mac-x64.dmg` (Intel) on macOS, `Plicea-<version>-linux-x86_64.AppImage` or `-linux-x64.tar.gz` on Linux. Every change to `develop` has the same files as artifacts of its Build run. It needs git 2.38 or newer on the computer. Where it finds none, it says so in a notice, and its administration portal (menu File, Open Administration Portal; then Settings, Git) installs git on Windows and macOS with "Download and Install", or takes the path of one.

On Windows it can be installed with winget as well, which installs git with it where the computer has none: `winget install EtAlii.Adp.Plicea.Desktop.Preview` for the previews, and `winget install EtAlii.Adp.Plicea.Desktop` for the releases once there is one. Add `--scope machine` to install it for everyone on the computer. winget has a version a day or two after its release, once winget-pkgs has taken it in; the app then updates itself as below. The program without a window of its own, as one command, is `EtAlii.Adp.Plicea.Service` (`../container/README.md`).

With Node.js 22 or newer, on any system, `npx @etalii/plicea [folder]` starts this app from npm, without an installer: the package `@etalii/adp-plicea-desktop` holds these files and the program and depends on Electron, which it fetches the first time (`../npm/README.md`). It does not update itself; `npx @etalii/plicea@latest` starts the newest release and `@next` the newest preview.

The app is not signed with a certificate. Windows says it protected the computer the first time: "More info", then "Run anyway". macOS refuses it the first time: open System Settings, Privacy & Security, and "Open Anyway" under the message about Plicea.

On Windows and Linux the window has no title bar of its own: Plicea's header is the title bar, as in IntelliJ, with the system's window buttons at its right end in the header's colours. Its empty space moves the window, a double click on it maximises it, and snapping to a side or corner works as for any window. A page without the IDE's header, such as the sign-in, has a strip along its top that does the same. The app's commands are in the menus of the IDE and the administration portal, and only there when the page runs in the app (`src/core/client/portal/ide/app/app.ts`); in a browser those menus are as they always were. macOS keeps its title bar, and has the app's menu in the menu bar too. The app adds this to the pages itself (`preload.cjs` and `DESKTOP_CSS` in `main.mjs`), so the pages are the same as in a browser.

It starts on the folder chosen last, or on the person's Documents folder, where it lists the projects. The first time it shows the set-up of the administration portal, as the program does in a browser.

| App command in the menus | Does |
|---|---|
| File, Open Folder | Starts the program again on another folder, such as the folder of a clone; the app remembers it |
| File, Restart Program | Starts the program again on the same folder |
| File, Open Administration Portal | Shows the administration portal in the window (the administration portal has Open User Portal of its own) |
| File, Open in Browser | Opens the page of the window in the person's browser |
| File, Exit (Quit Plicea on macOS) | Stops the program and closes the app |
| View, Reload Page / Developer Tools | What a browser has and the app has no bar for |
| Help, Start Code and Addresses | The start code, which is asked for when an account is made or a password is set, and where the two portals are |
| Help, Program Output | What the program said, as a terminal would show it |
| Help, Source and Issues | The repository of Plicea on GitHub |

Help, Getting Started opens the getting-started page of plicea.net, in the app and in a browser alike.

## Taking a tool out

The installed app keeps every tool that can be taken out of Plicea, which is each tool but the system tools (the structure of a project, the IDE's own and the administration portal's), as a folder of its own: `%LOCALAPPDATA%\Programs\Plicea\resources\tools\<tool>@<version>` on Windows (where it was installed for one person, as it is by default), `Plicea.app/Contents/Resources/tools/` on macOS and `resources/tools/` beside the executable on Linux (`after-pack.mjs`). Settings, Tools lists that folder first among the folders tools are found in. A tool is taken out by removing its folder: the documents that use it close, and it is off for every project a moment later, with every tool that cannot run without it, as Problems says, and once the program starts again (File, Restart Program) it is not there at all. A package of a tool put in that folder is added to every project, as in any folder tools are found in. Installing a newer version of Plicea, as an update does, brings back every tool it comes with. On macOS a change in the app's folder breaks its signature, so there it is better to switch a tool off (Settings, Tools). Started from a clone (`npm run application`), the app takes those tools from the packages the build made of the clone's `src/tools` (`dist/pages/tools/packages/`), which Settings, Tools lists in the same place; a tool folder taken out of `src/tools` has the program built again at the next start (`src/service/fresh.mjs`), and Reload on the Tools page builds the packages again from `src/tools` and takes in every tool that changed, was taken out or was added, without a restart. The app started from npm has its tools inside the program, as `npm run service` has.

## Updates

The app looks for a newer version among the releases of this repository on GitHub when it starts and every 15 minutes after (Settings, Updates: every 15 minutes, hour, 4 hours, day, or only at the start and when asked), and when asked (Help, Check for Updates, right above About). A preview of the app (a version such as 0.1.3-preview.2) is told of newer previews and releases, a release only of newer releases (`releases.mjs`). A newer version shows as an Update Plicea button, outlined in blue, beside the settings button at the top right, as a JetBrains IDE shows its own. Its menu has Download Update (from the version you have to the new one), What's New (the release on GitHub), Options (Skip This Update, which hides this version for good, and Configure Updates, the Updates page of the Settings) and Remind Me Later (hides it for a day). A newer version shows again at once.

The Windows installer's app and the AppImage download it with Download Update, while the button says how far it is, and install it when Plicea is quit, or at once with Restart to Update, which the button then says (electron-updater, from the `latest.yml` and `latest-linux.yml` every release carries, read from the release `releases.mjs` chose; `updates.mjs`). What the updater does is written to `updates.log` in the app's data folder (`%APPDATA%\Plicea` on Windows, `~/.config/Plicea` on Linux). Where it cannot install, the button stays and Download Update opens the release to download instead. The macOS app, which is not signed, the tar.gz and an app started from a clone say where to download it instead.

A folder named on the command line (`Plicea C:\git\my-repository`) is opened in place of the one remembered.

## Building it

With the program built in the folder above (`npm run build` there), in this folder:

```text
npm ci
npm start
```

`npm start` runs the app from its sources; `npm run dist` writes the installer of the system it runs on into `out/`. `node ../test/desktop/smoke.mjs <the app's executable>` starts the app that was built, on a folder and with data of its own, and checks that it shows the set-up and stops the program when it quits (on Linux under `xvfb-run -a`). The `desktop` jobs of `.github/workflows/outputs.yml` do all of this on Windows, macOS and Linux.

## winget

Each release is submitted to [winget-pkgs](https://github.com/microsoft/winget-pkgs) by `.github/workflows/winget.yml`, which `release.yml` starts once the release has its files, as two products: this app from its installer (`EtAlii.Adp.Plicea.Desktop`) and the service from its executable (`EtAlii.Adp.Plicea.Service`), each with `.Preview` after it for the previews. `../../winget.mjs` writes the three manifests of each from the SHA-256 of the file, winget checks them where the runner has it, and wingetcreate opens the pull requests into winget-pkgs from Peter's fork, with the repository secret `WINGET_TOKEN`, a classic GitHub token of his with the `public_repo` scope. Without the secret the manifests are written, checked and kept as artifacts, and nothing is submitted. Started by hand (Actions, Winget, Run workflow) it submits a release made before, by its tag. The jobs of `outputs.yml` that make the installer and the service write and check their manifests on every build, so a change that breaks them shows before a release.

On macOS the app is signed ad hoc, with no certificate, by `after-pack.mjs`, since an Apple silicon Mac runs no app that is not signed at all.
