# What library-jupyter is made of

Python in the page is Pyodide, which the build copies into the package's `assets/` folder (`assets.mjs`): its own files from its package of npm, which Plicea's `package.json` names at an exact version, and the wheels of the packages a notebook has without installing them, each held to the SHA-256 Pyodide's lock file gives it. None of it is kept in the repository, and no page loads it until a cell is run.

| Part | Version | Licence | What it gives |
| --- | --- | --- | --- |
| [Pyodide](https://pyodide.org/) (`pyodide` on npm) | 314.0.8 | MPL-2.0 (`LICENSE-Pyodide`) | Python compiled to WebAssembly, and the loading of packages in a worker |
| CPython, as Pyodide carries it | 3.14.2 | PSF-2.0 (`LICENSE-CPython`) | The interpreter and its standard library (`python_stdlib.zip`) |
| [numpy](https://numpy.org/) | 2.4.6 | BSD-3-Clause, with parts under 0BSD, MIT, Zlib and CC0-1.0 (`LICENSE-numpy`, the others in its wheel) | Arrays and their mathematics |
| [pandas](https://pandas.pydata.org/) | 3.0.2 | BSD-3-Clause (`LICENSE-pandas`) | Tables of data, read from CSV and shown as HTML |
| [matplotlib](https://matplotlib.org/) | 3.10.8 | Matplotlib License, PSF-based (`LICENSE-matplotlib`) | Charts, drawn as pictures under their cell |
| contourpy | 1.3.3 | BSD-3-Clause (`LICENSE-contourpy`) | Contours, for matplotlib |
| cycler | 0.12.1 | BSD-3-Clause (`LICENSE-cycler`) | The colours and styles matplotlib cycles through |
| fonttools | 4.62.1 | MIT (`LICENSE-fonttools`) | The reading of fonts, for matplotlib |
| kiwisolver | 1.5.0 | BSD-3-Clause (`LICENSE-kiwisolver`) | The layout of matplotlib's figures |
| pillow | 12.2.0 | MIT-CMU (`LICENSE-pillow`) | Pictures, for matplotlib |
| pyparsing | 3.3.2 | MIT (`LICENSE-pyparsing`) | Parsing, for matplotlib |
| python-dateutil | 2.9.0.post0 | Apache-2.0 or BSD-3-Clause (`LICENSE-python-dateutil`) | Dates, for pandas |
| pytz | 2026.1.post1 | MIT (`LICENSE-pytz`) | Time zones, for pandas |
| six | 1.17.0 | MIT (`LICENSE-six`) | What python-dateutil needs of older Pythons |
| packaging | 26.1 | Apache-2.0 or BSD-2-Clause (`LICENSE-packaging`, `LICENSE-packaging-Apache`, `LICENSE-packaging-BSD`) | Versions of packages, for matplotlib and micropip |
| micropip | 0.11.1 | MPL-2.0 (`LICENSE-micropip`) | `%pip install` |

The wheels are taken from Pyodide's CDN, `https://cdn.jsdelivr.net/pyodide/v314.0.8/full/`, and where that cannot be reached from the release's archive on GitHub, `pyodide-314.0.8.tar.bz2`, whose SHA-256 `assets.mjs` pins. Pyodide and micropip are under the Mozilla Public License 2.0, which asks that their source stays available: it is, unchanged, at <https://github.com/pyodide/pyodide/tree/314.0.8> and <https://github.com/pyodide/micropip>.

The licence texts are as the packages carry them: Pyodide's and CPython's from their repositories at the versions above, the others from the `.dist-info` folder of each wheel, which carries them too.

| File | SHA-256 |
| --- | --- |
| `LICENSE-CPython` | `b0e25a78cffb43f4d92de8b61ccfa1f1f98ecbc22330b54b5251e7b6ba010231` |
| `LICENSE-Pyodide` | `1f256ecad192880510e84ad60474eab7589218784b9a50bc7ceee34c2b91f1d5` |
| `LICENSE-contourpy` | `34170979fc64f4f5e6dfa66ef27dec314ffffc5852000c60f4836ec1dfbf156e` |
| `LICENSE-cycler` | `f1218143d766da3fea66f13396b7f15df46a83303f29bf96ba6e98eb4d42f408` |
| `LICENSE-fonttools` | `6787208f83f659ccbc2223b2fde952ffa6f7e8aca62f1a8a2bf5bc51bb1b2383` |
| `LICENSE-kiwisolver` | `529c40e5f67f2f88904657a9f7879ae2f8dc76bc9bfef9cb10d988b48804ed61` |
| `LICENSE-matplotlib` | `5a1a81ea301728c8bba2933da832c0cd62229daf20893a024ab3d53244468dbc` |
| `LICENSE-micropip` | `1f256ecad192880510e84ad60474eab7589218784b9a50bc7ceee34c2b91f1d5` |
| `LICENSE-numpy` | `1be1df33863f97a7bc1c4d67980bd6c69c9a6fef0a5ee76e6ad6cb91e56e8491` |
| `LICENSE-packaging` | `cad1ef5bd340d73e074ba614d26f7deaca5c7940c3d8c34852e65c4909686c48` |
| `LICENSE-packaging-Apache` | `0d542e0c8804e39aa7f37eb00da5a762149dc682d7829451287e11b938e94594` |
| `LICENSE-packaging-BSD` | `b70e7e9b742f1cc6f948b34c16aa39ffece94196364bc88ff0d2180f0028fac5` |
| `LICENSE-pandas` | `9850f6b5bdef7346503065807b878deb8058b976c5c329f4c4d23bf4796ce9ae` |
| `LICENSE-pillow` | `15181e7363dca9aed78b79bebebc7fde7f1814b8bd311ea3b87ae8ccadfc185b` |
| `LICENSE-pyparsing` | `a5425f9dc14ac74d4c5f0b679e941f2442e32cca7452a4418d5b1a49893ebe4e` |
| `LICENSE-python-dateutil` | `ba00f51a0d92823b5a1cde27d8b5b9d2321e67ed8da9bc163eff96d5e17e577e` |
| `LICENSE-pytz` | `be8b1a37ebe26c592a90f6c0eb33103a7f383ce2f4d7498c0af9a526990a07b8` |
| `LICENSE-six` | `4375ba20e2b9c6c4e7cad2940a628fd90e95cc3d50ee92aae755715d8ba1fbd0` |

What it does not do: `%pip install` installs only what the build holds, since the pages may fetch nothing from elsewhere; a cell runs no shell command and no cell magic; and there is no `input()`, as a worker has no way to ask while it runs.
