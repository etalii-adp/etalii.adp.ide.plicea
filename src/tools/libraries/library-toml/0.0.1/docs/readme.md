# TOML

What Plicea's tools that keep their files as TOML share: the text read as what it holds, each part with where it is written, and changes made as splices of that text, so that everything a person or another program wrote around them stays as it was.

![A Rust solution in its designer: its Cargo.toml is TOML read and changed through this library](code-rust-solution.png)

## What you can do

- Read a TOML file and know, for every key, value and table, the line and column it is written on.
- Change one value, or one entry of a list, in the way it is written already (a line, an inline table, dotted keys or a table of its own), while the rest of the file stays byte for byte as it was, with its comments, its order and its line endings.
- Tell on which line a text stops being TOML, and read the rest of it all the same.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
