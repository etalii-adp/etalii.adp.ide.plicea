# Plicea on npm

Part of the [README](../../README.md) of Plicea.

Plicea is published on npm as three packages, under the `@etalii` scope, each with the version of the release:

| Package | What it is | Started with |
|---|---|---|
| `@etalii/adp-plicea-service` | The program of a real workspace, the one file the build makes with the pages inside it (`src/service/`), with the commands `adp-plicea-service` and `plicea-service` | `npx @etalii/adp-plicea-service [folder] [arguments]` |
| `@etalii/adp-plicea-desktop` | The desktop app of `src/desktop/` (`main.mjs`, `preload.cjs`, `updates.mjs`, `releases.mjs`) with the program beside it in `program/`, and the command `adp-plicea-desktop`, which starts it in Electron | `npx @etalii/adp-plicea-desktop [folder]` |
| `@etalii/plicea` | A short name for the desktop app: it depends on `@etalii/adp-plicea-desktop` of its own version, and its command `plicea` starts that package's with the same arguments | `npx @etalii/plicea [folder]` |

All three need Node.js 22 or newer, and the program git 2.38 or newer, as everywhere.

## Why the desktop package depends on Electron

The desktop package is the app itself, not an installer: it depends on `electron` of the version the installers are built with, and its command starts Electron's program on the app's folder, as `npm run application` does on a clone. The same package works on Windows, macOS and Linux, is as small as the program (about 3 MB packed), and needs nothing of the GitHub release. Downloading the installer of the platform from the release instead would have to mount a disk image on macOS, take a program that is not signed past Gatekeeper, and keep a second copy of every platform's files; the installers stay the way to install Plicea for good.

Electron's own program is fetched by Electron's install script, which npm 12 no longer runs for an installed package (`allowScripts`). The command therefore runs that script itself the first time, when Electron's `path.txt` is missing, and says so (`desktop/adp-plicea-desktop.mjs`). Run as root on Linux it adds `--no-sandbox`, which Chromium needs there.

Started from npm, the app is not packaged: `main.mjs` finds the program in `program/` beside it, and the app does not update itself. A newer version shows as the Update Plicea button, which opens its release; `npx @etalii/plicea@latest` starts it.

## Files

| File | Does |
|---|---|
| `pack.mjs` | Writes the three packages to `out/npm/<folder>/` from the build and packs each to `out/npm/etalii-<name>-<version>.tgz`: `node src/npm/pack.mjs <version>`, after `npm run build` |
| `publish.mjs` | Publishes the packed files, the desktop package before `@etalii/plicea`: `node src/npm/publish.mjs <version> [--dry-run]` |
| `service/`, `desktop/`, `plicea/` | Each package's command and its README, which npm shows as the package's page |

`test/npm/smoke.mjs` installs the three packed files together without install scripts, as `npx` with npm 12 does, starts the service from its command (`test/hosting/smoke.mjs`), and starts the desktop app through the command of `@etalii/plicea`, which has to fetch Electron itself (`test/desktop/smoke.mjs --app`).

## In the workflows

- On every pull request and every change to `develop`, the `npm` job of `outputs.yml` builds, packs, runs the smoke test under `xvfb-run`, runs `publish.mjs --dry-run`, and keeps the packed files as the artifact `npm-packages`.
- On a tag `vX.Y.Z`, the `npm` job of `release.yml` publishes that artifact once the GitHub release is made. A release goes under the dist-tag `latest`, a preview (`-preview.N`) under `next`. While a package has nothing but its placeholder under `latest`, a preview goes under `latest` instead, so `npx @etalii/plicea` works before the first release. A version already on npm is left alone, so a release can be run again.
- It publishes with npm's trusted publishing: the job's OIDC token (`id-token: write`) is what npm trusts, for the workflow `release.yml` of this repository, so no npm token is a secret of the repository, and every version carries its provenance, which npm shows on the package's page.

## Setting it up on npmjs.com, once

npm lets a package trust a workflow only once the package exists, so each is published by hand once, as a placeholder `0.0.0-placeholder`, and then told to trust `release.yml`. This needs an npm account that may publish to the `@etalii` organization (as for `@etalii/lark`), with two-factor authentication, and npm 11.15 or newer for `npm trust`. In PowerShell on Fractal:

```powershell
npm install --global npm@12
npm login
$repository = @{ type = 'git'; url = 'git+https://github.com/etalii-adp/etalii.adp.ide.plicea.git' }
foreach ($name in '@etalii/adp-plicea-service', '@etalii/adp-plicea-desktop', '@etalii/plicea') {
  $folder = Join-Path $env:TEMP ('npm-placeholder-' + ($name -replace '[@/]', '-'))
  New-Item -ItemType Directory -Force $folder | Out-Null
  @{ name = $name; version = '0.0.0-placeholder'; license = 'Apache-2.0'; description = 'Plicea, where every context unfolds. Placeholder until the first version is published.'; repository = $repository } |
    ConvertTo-Json | Set-Content -Encoding ascii (Join-Path $folder 'package.json')
  Push-Location $folder
  npm publish --access public --tag placeholder
  Pop-Location
  npm trust github $name --repository etalii-adp/etalii.adp.ide.plicea --file release.yml --allow-publish --yes
}
```

`npm trust list @etalii/plicea` shows what each trusts. The same can be set on npmjs.com instead: the package, Settings, Trusted Publisher, GitHub Actions, with organization `etalii-adp`, repository `etalii.adp.ide.plicea`, workflow `release.yml` and no environment.

Once the first tag has published all three, each package's Settings, Publishing access, can be set to "Require two-factor authentication and disallow tokens", since the workflow needs no token, and the placeholders can be marked as such:

```powershell
foreach ($name in '@etalii/adp-plicea-service', '@etalii/adp-plicea-desktop', '@etalii/plicea') {
  npm deprecate "$name@0.0.0-placeholder" 'A placeholder: install the latest version.'
}
```
