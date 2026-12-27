# Rust Solution

A designer for Rust solutions: the root `Cargo.toml` of a Cargo workspace, which holds the crates of a Rust solution, shown in the hierarchy and opened in a designer of its members, what its crates share and its dependencies.

![The Atlas meters solution on the Members page of the designer](code-rust-solution.png)

## What you can do

- See the crates of the workspace, each with its name, version and the folder it is in, and open one from its line, on the Members page.
- Add a crate of the hierarchy to the workspace, or a folder pattern such as `crates/*`, and take one out again.
- Set what the crates share, such as their version, edition and licence, and the resolver of the dependencies on the Shared page, and the dependencies they take from the workspace, with their versions and features, on the Dependencies page.
- Build and check every crate, in the Debug or Release profile, and run any program of them from the bar at the top or from the run configurations in the title bar, stop what runs, and read what it wrote in the Console window. This needs Plicea on your own computer with [Rust](https://rustup.rs) installed.
- See what the Cargo.toml says wrong, a member without a Cargo.toml, and what the compiler finds wrong, in the Problems panel; an error of the compiler opens its file.
- Edit the file as text whenever you like: the designer changes only what you change and keeps the comments, the order and the line endings of the rest.
- Let the agent read the solution and change its members, what its crates share and its dependencies, build, check and run it, list and run its tests, and work on a solution together with others through Collaborate.

## Where it got its ideas

The pages follow Cargo's workspaces; the bar and the run configurations follow JetBrains RustRover.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
