# Data languages library

What the language tools of files that hold data share. It shows nothing and keeps no file of its own: a language tool, as the ADP settings language, says which schema a file is held to, and this library does the work.

![An .adp file open as text, checked through this library: a key its kind does not keep is listed in Problems](adp-language.png)

## What it does

- Reads a text as JSON or as YAML, and says where it breaks.
- Holds what it read to a JSON Schema: a value of the wrong type, a value that is none of those allowed, a key the schema does not know and a key that is missing, each with where it is in the text.
- Offers what a place may hold: the keys an object can still take, and the values a key allows.
- Says what a key is for, as its schema describes it.

All of it runs beside Plicea's service, so typing never waits for it.

## Where it runs

Everywhere Plicea does, the online version included.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
