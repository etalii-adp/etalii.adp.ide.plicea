id: 5ft07f7v0780um2yty7twu3u8
name: "What may cause it"
kind: adp/knowledge-designer@0.0.1
properties:
  - { id: 5ytj56rlnzd0oo9df0gx7gvpg, name: "Name", type: text, title: true }
  - { id: 329i2h7r72lmifw2nkjyrwb82, name: "Which litter", type: selection, options: [{ id: 1u1pev0rmhob3le18ew144t5z, name: "Beside the containers", colour: orange }, { id: 85i138qckyqqh5f7p53nx4cz4, name: "In the centre", colour: blue }, { id: cgdsp1erloypem0ck1qku6au1, name: "On the river bank", colour: teal }, { id: 5fe1ngnvbl9f3xf1mmobq33oo, name: "The whole city", colour: gray }, { id: 0vwcha50y8lcs6hlv3449bwwo, name: "Household waste", colour: green }] }
  - { id: 2lw2m19gwwwfw6frusonk5a0f, name: "Who says so", type: text }
  - { id: 46fk75mzxfw3yqhxuh9rhi1sc, name: "Rests on", type: relation, target: 4oaqgqdhb97dibgbeu79jzpej, limit: one }
views:
  - { id: 6z0jqgbl2dnv5pedvdaypysp2, name: "All", columns: [{ property: 5ytj56rlnzd0oo9df0gx7gvpg, width: 340 }, { property: 329i2h7r72lmifw2nkjyrwb82, width: 210 }, { property: 2lw2m19gwwwfw6frusonk5a0f, width: 220 }, { property: 46fk75mzxfw3yqhxuh9rhi1sc, width: 420 }] }
rows:
  - { id: 3bp65er7fw8xfhlhs4sh24o3e, cells: [{ property: 2lw2m19gwwwfw6frusonk5a0f, text: "The city points here" }, { property: 329i2h7r72lmifw2nkjyrwb82, option: 1u1pev0rmhob3le18ew144t5z }, { property: 46fk75mzxfw3yqhxuh9rhi1sc, rows: [{ row: 602akpbb1xtvnwutxr41ib5bi }] }, { property: 5ytj56rlnzd0oo9df0gx7gvpg, text: "Other worries than waste" }] }
  - { id: 3cp1jtgl7bpcv61tkw7bx1f9o, cells: [{ property: 2lw2m19gwwwfw6frusonk5a0f, text: "Said by residents" }, { property: 329i2h7r72lmifw2nkjyrwb82, option: 1u1pev0rmhob3le18ew144t5z }, { property: 46fk75mzxfw3yqhxuh9rhi1sc, rows: [{ row: 602akpbb1xtvnwutxr41ib5bi }] }, { property: 5ytj56rlnzd0oo9df0gx7gvpg, text: "No way to move something big" }] }
  - { id: 1iok3m8buokzxdgsb2ibyzbmu, cells: [{ property: 2lw2m19gwwwfw6frusonk5a0f, text: "Said by the collector" }, { property: 329i2h7r72lmifw2nkjyrwb82, option: 1u1pev0rmhob3le18ew144t5z }, { property: 46fk75mzxfw3yqhxuh9rhi1sc, rows: [{ row: 602akpbb1xtvnwutxr41ib5bi }] }, { property: 5ytj56rlnzd0oo9df0gx7gvpg, text: "It is taken away at once, so why not" }] }
  - { id: 7qm99dzr7lcrtu5rkkcwnasjt, cells: [{ property: 2lw2m19gwwwfw6frusonk5a0f, text: "Our own idea" }, { property: 329i2h7r72lmifw2nkjyrwb82, option: 85i138qckyqqh5f7p53nx4cz4 }, { property: 46fk75mzxfw3yqhxuh9rhi1sc, rows: [{ row: en05mdoafmy669hrrme6vazap }] }, { property: 5ytj56rlnzd0oo9df0gx7gvpg, text: "Eating and drinking on the way" }] }
  - { id: c30tfyd5t9fyo3p3dlpleoocr, cells: [{ property: 2lw2m19gwwwfw6frusonk5a0f, text: "Said by researchers" }, { property: 329i2h7r72lmifw2nkjyrwb82, option: cgdsp1erloypem0ck1qku6au1 }, { property: 46fk75mzxfw3yqhxuh9rhi1sc, rows: [{ row: 5juc674e8aazdkkz8ko2ujr0t }] }, { property: 5ytj56rlnzd0oo9df0gx7gvpg, text: "Wind, rain and the sewer" }] }
