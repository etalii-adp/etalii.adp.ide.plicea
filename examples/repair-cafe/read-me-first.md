# Repair café

A repair café has too much work and too few volunteers. This is the project of four videos that each walk through one tool, from an empty document to a finished one. Open a document here and follow along, or change it and see what happens.

## How it is composed

The area **The café** holds the documents of three videos.

- **Too much work**: a causal loop diagram. Volunteers who stay longer make the pile smaller today, and tired volunteers make it bigger in two months. Choose Visualize to let it run, and pick a scenario, **Longer hours** or **Teach visitors**, to compare.
- **A second café**: a mind map of what a new repair café needs. The branches that stayed thin show what nobody had thought of. The icon beside **Volunteers** leads to the causal loop diagram.
- **Repairs** and **Volunteers**: two tables that know about each other. A repair has a state, a date and what it needs; a volunteer has skills, and the hours of the repairs are added up in a column of their own. The view **Toaster on Saturday** answers who can fix the toaster.

**RepairCafe.Bookings** is a small .NET program that takes bookings. It builds without a warning, and it has two mistakes. Open its Dependencies view and look at Problems before you read on.

## The two mistakes

- `Reminders` is a singleton, so there is one for as long as the program runs, and with `sqlite` as storage it holds a store that is made for one request. In `Program.cs`, change `AddSingleton<Reminders>` to `AddScoped<Reminders>`.
- In production, messages go out through `TextMessageNotifier`, which asks for an `ISmsGateway` that nobody registers. Add `services.AddSingleton<ISmsGateway, SmsGateway>();` below the line that registers `TextMessageNotifier`.

Read the dependencies again, and both are gone.

## What it is not

The café, its volunteers and its program are made up. The causal loop diagram is a sketch of what may drive what, with every push equally strong; it is no forecast. The program keeps its bookings in memory, its `Database` writes nothing, and its gateway sends nothing.
