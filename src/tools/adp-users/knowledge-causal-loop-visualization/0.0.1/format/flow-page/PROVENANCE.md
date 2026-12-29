# Where the template comes from

`template.ts` holds the flow page of the causal loop diagram (etalii.adp specs 074 and 082), the page "Generate visualization" and "Save as a page" write and the Visualize view shows (as two files made from it, `frame.ts`). Its `TEMPLATE` is the desktop host's `flow_page.html`, byte for byte, as etalii.adp.ide.vscode copies it; both repositories are licensed under the Apache License 2.0, as this one is. Do not edit it by hand: a correction goes to the desktop host, arrives in etalii.adp.ide.vscode with a newer copy, and is copied here from there. `tests/flow-page.test.ts` holds the copy to the SHA-256 below.

| File | Repository | Path | Commit | SHA-256 |
|---|---|---|---|---|
| `flow_page.html` | `etalii.adp.ide.desktop` | `modules/diagrams/causal-loop-diagram/src/flow_page.html` | `e9a9af9b626548934c93286dd617062ecc20ee5c` | `fd6f5e53dc32f73cd0fdbed71a013a2947400fd863f4f1c82e6f5e7ee74c1b1e` |
| `etalii.adp.ide.vscode/src/core/plugins/cld-flow-page/template.ts` | `etalii.adp.ide.vscode` | `etalii.adp.ide.vscode/src/core/plugins/cld-flow-page/template.ts` | `6a739d66c130cd5c433ce68068b43c52af6e060f` | the same `TEMPLATE` |

**Extended locally** (`features/cld-inspection-scenarios`): this copy carries changes the desktop host does not have
yet — the Inspection heatmap (green to red by what is better for a variable, blue where nothing is said), the
scenarios of the diagram with the pressures and impacts they overwrite, the external pressure sliders stepping by
0.05, the impact a variable's outgoing influence is multiplied with, loop marks placed where the diagram places
them rather than in the middle of their variables, scenarios that add or take away variables, arrows and loops or say
an arrow's effect or delay otherwise, None in place of "Diagram as saved", and what a change of scenario changed lit
up for a moment. Its `TEMPLATE` is no longer the copy above;
`tests/flow-page.test.ts` holds the SHA-256 of the extended one. These changes go to the desktop host, to arrive here
with a newer copy.
