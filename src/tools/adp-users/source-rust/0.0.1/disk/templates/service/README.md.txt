# Tasks service

An API that keeps tasks: what has to be done, by when, and whether it is done.

| Crate | Holds |
| --- | --- |
| `crates/tasks-domain` | What a task is and the rules it keeps. It knows nothing of HTTP or a database. |
| `crates/tasks-service` | The endpoints, with axum, and where the tasks are kept. |

## Run it

It needs [Rust](https://rustup.rs) 1.88 or later.

```
cargo run
```

It answers at http://localhost:{{port-rust}}/api/tasks and keeps the tasks in memory, so they are gone when it stops.

{{#postgres|sqlserver|mongodb}}
Start the database as its README in the Data area says, and name the file with its address:

```
cargo run -- database.env
```

{{/}}
Test it with `cargo test`.

## Make it yours

Rename the task to what your service is about, change its rules in `tasks-domain` and the tests that hold them, and the endpoints and the store follow.
