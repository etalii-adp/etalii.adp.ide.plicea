# Where the template comes from

`template.ts` holds the flow page of the causal loop diagram (etalii.adp specs 074 and 082), the page "Generate visualization" and "Save as a page" write and the Visualize view shows (as two files made from it, `frame.ts`). Its `TEMPLATE` is the desktop host's `flow_page.html`, byte for byte, as etalii.adp.ide.vscode copies it; both repositories are licensed under the Apache License 2.0, as this one is. Do not edit it by hand: a correction goes to the desktop host, arrives in etalii.adp.ide.vscode with a newer copy, and is copied here from there. `tests/flow-page.test.ts` holds the copy to the SHA-256 below.

| File | Repository | Path | Commit | SHA-256 |
|---|---|---|---|---|
| `flow_page.html` | `etalii.adp.ide.desktop` | `modules/diagrams/causal-loop-diagram/src/flow_page.html` | `e9a9af9b626548934c93286dd617062ecc20ee5c` | `fd6f5e53dc32f73cd0fdbed71a013a2947400fd863f4f1c82e6f5e7ee74c1b1e` |
| `src/core/plugins/cld-flow-page/template.ts` | `etalii.adp.ide.vscode` | `src/core/plugins/cld-flow-page/template.ts` | `6a739d66c130cd5c433ce68068b43c52af6e060f` | the same `TEMPLATE` |
