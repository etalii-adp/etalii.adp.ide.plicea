# Rust Tests

The tests of a Rust solution, project, group or area: the unit, integration and documentation tests of its crates, gathered from everything below where you add the tool, run with cargo and shown with their results.

![The tests of the Atlas meters solution, one of them chosen with its result](code-rust-tests.png)

## What you can do

- Add the tool to a Rust solution, a Rust project, a group or an area with Add Tool, and remove it again with Remove Tool; it shows as the Tests view beside the item's own.
- See every Rust file with tests of the crates below, and in it each function marked as a test with the modules it is in, before anything is run. Tests of the documentation, and those a macro makes, are listed once they ran.
- Run every test, the tests of one crate or file, or a single test, from the view or from the run configurations of the title bar, and see which passed, failed or were ignored, how long they took, and where a failed one panicked with what it said and wrote. Running needs Plicea on your own computer with [Rust](https://rustup.rs) installed.
- Open a test's file from its row.

## Where it got its ideas

The view follows the test runner of JetBrains RustRover; the names of the tests follow cargo-nextest.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
