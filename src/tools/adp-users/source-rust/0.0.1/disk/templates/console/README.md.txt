# Task tool

A command-line tool that keeps a list of tasks in a file.

```
cargo run -- add "Call the plumber" --due 2030-05-01
cargo run -- list
cargo run -- done 1
```

It needs [Rust](https://rustup.rs) 1.88 or later. The tasks are in `tasks.json` in the folder it runs in; `--file` names another. Test it with `cargo test`.

`crates/task-tool-core` holds the list and its rules, and `crates/task-tool` the commands. A new command is a case of `Command` in `main.rs` and what it does in `run`.
