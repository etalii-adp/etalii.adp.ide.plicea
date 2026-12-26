# Rust Project

A designer for Rust projects: the `Cargo.toml` of one crate, a library, a program or both, and the folder it is in. The project is shown in the hierarchy wherever it sits, with the files and folders of its folder under it, and opens in a designer of its package, dependencies and features.

![The meter service, a crate of the Atlas meters solution, on the Dependencies page of the designer](code-rust-project.png)

## What you can do

- Set the package's name, version, edition, oldest version of Rust, description, licence and repository on the Package page, or take one from the workspace.
- Add, change and remove its dependencies on the Dependencies page: from crates.io by their versions, from a folder, from a git repository or from the workspace, each with its features and whether it is needed to run, to test or to build the crate.
- Add, change and remove its features, with what each turns on, on the Features page.
- Build and check it, in the Debug or Release profile, run its programs and stop what runs from the bar at the top or from the run configurations in the title bar, and read what it wrote in the Console window. This needs Plicea on your own computer with [Rust](https://rustup.rs) installed.
- See what the Cargo.toml says wrong, and a dependency whose folder has no Cargo.toml, in the Problems panel.
- Edit the file as text whenever you like: the designer changes only what you change and keeps the comments, the order and the line endings of the rest.
- Let the agent read the crate and change its fields, dependencies and features, build, check and run it, list and run its tests, and work on it together with others through Collaborate.

## Where it got its ideas

The pages follow Cargo's manifest; the bar and the run configurations follow JetBrains RustRover.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
