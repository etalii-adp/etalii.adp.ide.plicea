# Reminders

A worker: it has no address of its own. Every ten seconds it asks the Tasks service which tasks are late, and reminds of each once a day.

## Run it

It needs [Rust](https://rustup.rs) 1.85 or later. Start the service first, as its own README says, and then:

```
cargo run
```

It asks the service at http://localhost:{{api}}; the variable `TASKS_URL` names another.

{{#kafka|rabbitmq}}
It also says what happened to a task the moment the service tells it. For that both need messaging: start it as its README in the Messaging area says, and set `MESSAGING_URL` for the service and for the worker.

{{/}}
Test it with `cargo test`.

## Make it yours

`src/late.rs` decides what is late and what is said of it, and `src/messages.rs` hears what happened. Do there what your solution has to do.
