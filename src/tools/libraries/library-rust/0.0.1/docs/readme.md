# Rust

What Plicea's Rust tools share: `Cargo.toml` files read and changed in place, the targets of a crate, the tests a Rust file holds, and building, checking, testing and running with cargo.

![A Rust solution in its designer, read and changed through this library](code-rust-solution.png)

## What you can do

- Read a workspace's members, what its crates share and its dependencies, and a crate's package, dependencies and features, each with the line it is written on, and what is wrong in them.
- Change one of them where it is written, in the way it is written, with the comments, the order and the line endings of the file kept.
- Find the programs of a crate and the tests of its Rust files before anything is run.
- Build, check, test and run with the cargo of your computer, with the errors of the compiler and the results of the tests read back.

## Settings

Settings > Tools > Rust holds what every Rust tool builds, checks, tests and runs with.

| Setting | What it says |
| --- | --- |
| cargo program | Where cargo is, by its path or that of its folder. Left empty, it is looked for on the PATH. The version that is found is shown below the field |
| Toolchain | The toolchain of rustup, as `stable`, `nightly` or `1.92.0`. It goes before the `rust-toolchain.toml` of a project; left empty, that file or the default of rustup says it |
| Default profile | `debug` or `release`, until another is chosen in a designer |
| Environment variables | Added to the environment of every build, test and run |

The program and the variables are set by you or the host instance alone, never by a project or a workspace, and the variables are kept as plain text.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
