# The red curtain

A theatre of ninety seats lets visitors give a ticket back: the money goes back, the seat is free again, and the first one on the waiting list hears about it. An AI wrote all of it from a feature specification, with twelve tests that all passed, and it still paid the same ticket back three times. This project is what the code looks like once somebody understands it, and it is the project of the video "The AI wrote it. Do you understand it?".

## How it is composed

- **Feature specs**: what was asked and what the AI made of it, as a GitHub Spec Kit project: the specification, the plan and the tasks of "Give a Ticket Back".
- **Tickets**: the Node.js project, in TypeScript, with fourteen tests. Its Dependencies view shows which objects the program hands to whom, and which bank is used when.
- **Understanding**: the check on it, made by people. "What we asked for" holds the six requirements of the specification, with the answer to what "a day before the show" means and a question that is still open. "Why is this file here" is a knowledge table that asks of every file which requirement wanted it and which test checks it. "No answer is not a no" is the scribble that shows how one ticket is paid three times.

## What to try

- Open "Why is this file here" and look at the row of `retrying-bank`. It had no requirement and no test: the AI had added it to be helpful.
- Open **Tickets**, choose **Dependencies**, and switch Bank between `practice` and `real`: the tests only ever used the first.
- Choose **Tests**, then **Run All**: fourteen tests.
- Put the mistake back: in `src/bank.ts` write `key?:` in place of `key:`, and take the key out of the payment in `src/box-office.ts`. Now one test is red. It is the one that was missing.
- Answer the open question at the requirement "A ticket is paid back once": what if the bank never answers at all?

## What it needs

Running the tests needs Node.js 22.18 or newer, and Plicea on a computer of your own. The tests need no package to be installed. The specification, the requirements, the table, the scribble and the code can be read in the online version as well.

## How it was made

The code was written with Claude for the video, with the mistake put in on purpose. The theatre, its visitors, Sam and Ines are made up.
