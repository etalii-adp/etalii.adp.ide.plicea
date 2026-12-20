# Agent Behavior Modelling examples

Five behavior models: the instructions of chat agents written as behavior trees. Each `.md` is the instruction file the agent reads; the tree is the bulleted list under its heading Behavior.

| Where | The model | What it shows |
|---|---|---|
| `outage-triage.md` | Outage triage behavior | Written for the Atlas platform: the triage of an alert, with a Retry, a Do together that gathers evidence, a Delegate, an Only while around a rollback that asks approval first, and a Repeat until |
| `pull-request-reviewer/` | Pull request reviewer | A Try in order whose first branch skips the work; a Do together gathering context; a Retry; notes under nodes; an Ask approval before the only outward-facing step |
| `customer-support/` | Customer support | Nested Try in order as routing; Ask the user to fill a missing fact; Delegate as the hand-over to a person; an approval around a refund |
| `bug-fixer/` | Bug fixer | The agentic loop: a Repeat until inside an Only while that keeps the change in scope; a Delegate that links another behavior file |
| `research-assistant/` | Research assistant | A Do together of three Delegates as sub-agents; a Repeat until as an evaluator loop; and a `layout:` block in its `.adp`, which lowers the root's children, and everything beneath them, below their computed height |

The four in folders are copied unchanged from the examples of the standalone IDE's Agent Behavior Modelling diagram (`src/diagrams/agent-behavior-modelling/examples` of etalii.adp.ide.standalone), with the registration (`.adp`) that names the diagram beside each, so the same files open in both. A registration holds nothing but where nodes were dragged to; a model without one opens too, and the registration is written the first time a node is dragged. These examples were written for ADP: a behavior tree written as an agent's Markdown instructions is a notation ADP defines, so no published corpus of it exists.
