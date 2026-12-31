id: az141kbubydkyq16m6k4wzeb4
name: "One signal box"
kind: adp/knowledge-cascading-dependency-graph@0.0.1
elements:
  - { id: 22326asarrfnl1zcumlyphh9m, name: "The old signal box", x: 0, y: 300, knockout: 25 }
  - { id: 78ph8yae5a8g0l9hrp25095wo, name: "Tracks into the hub", x: 270, y: 300, knockout: 25 }
  - { id: 5v0vrecpy1k90fk0fce8t9sfy, name: "Platforms", x: 540, y: 300, knockout: 25 }
  - { id: 1yxnxbrze0oh9slb4x0kuofno, name: "Train to Munich", x: 810, y: 140, knockout: 25 }
  - { id: cwn262nuo24yw7e842mz17ouk, name: "Train to Berlin", x: 810, y: 300, knockout: 25 }
  - { id: 5z0i1kk7qj3d9wxa7pup6kj9n, name: "Commuter trains", x: 810, y: 460, knockout: 25 }
  - { id: dd6dfn5b72t7510puwopan7xu, name: "Its carriages", x: 1080, y: 140, knockout: 25 }
  - { id: atwezoki4llu5xdbpx0mzhpqg, name: "Its crew", x: 1080, y: 300, knockout: 25 }
  - { id: 5t99syej7fco6wyx4rmkjy8bu, name: "A spare train", x: 1080, y: 620, knockout: 25, critical: true }
  - { id: e4m03h8cbnd2amew8c4luhdff, name: "The evening train", x: 1350, y: 300, knockout: 25, warning: 60 }
  - { id: ekfvwx048aa033t6hcsg7dgwa, name: "The last connection", x: 1620, y: 140, knockout: 25 }
  - { id: 55nqvzvs47uc9a7mplglrqdos, name: "300 passengers", x: 1620, y: 300, knockout: 25 }
  - { id: bgwhxe7qp8v6dubuc7r69bofu, name: "Tomorrow, first train", x: 1620, y: 460, knockout: 25 }
dependencies:
  - { id: 1lvzd1drixsi7wq3w3sdzckp5, from: 22326asarrfnl1zcumlyphh9m, to: 78ph8yae5a8g0l9hrp25095wo }
  - { id: dvanfship85oe9pv5owmzqc99, from: 78ph8yae5a8g0l9hrp25095wo, to: 5v0vrecpy1k90fk0fce8t9sfy }
  - { id: eo6dlifiwsaw0vtf3rx030jfp, from: 5v0vrecpy1k90fk0fce8t9sfy, to: 1yxnxbrze0oh9slb4x0kuofno }
  - { id: 0ubjbjto0dqkrs5o5rhvna15l, from: 5v0vrecpy1k90fk0fce8t9sfy, to: cwn262nuo24yw7e842mz17ouk }
  - { id: 6zuwq2x9mzig4rw39fi99ld6v, from: 5v0vrecpy1k90fk0fce8t9sfy, to: 5z0i1kk7qj3d9wxa7pup6kj9n }
  - { id: 8clix8mcifeforizx5uk9txw2, from: 1yxnxbrze0oh9slb4x0kuofno, to: dd6dfn5b72t7510puwopan7xu }
  - { id: 0ys8pnxwqw77gtwnp8l62crw4, from: cwn262nuo24yw7e842mz17ouk, to: atwezoki4llu5xdbpx0mzhpqg }
  - { id: 6hi4x9gxu9nwsgjy75d2dcs3u, from: dd6dfn5b72t7510puwopan7xu, to: e4m03h8cbnd2amew8c4luhdff }
  - { id: drdaymmvo9e9os7fwz0u8wocc, from: atwezoki4llu5xdbpx0mzhpqg, to: e4m03h8cbnd2amew8c4luhdff }
  - { id: 4ksqjv5wpywdxivr0sx3xjjn4, from: 5t99syej7fco6wyx4rmkjy8bu, to: e4m03h8cbnd2amew8c4luhdff }
  - { id: b6fb5sdjw8bd3k0d0zpvkcj4h, from: e4m03h8cbnd2amew8c4luhdff, to: ekfvwx048aa033t6hcsg7dgwa }
  - { id: 9jfoc4mslc4sy1x0ov6lvfyxh, from: e4m03h8cbnd2amew8c4luhdff, to: 55nqvzvs47uc9a7mplglrqdos }
  - { id: 11w61uhx0bsqgs7a4hoe5drjk, from: e4m03h8cbnd2amew8c4luhdff, to: bgwhxe7qp8v6dubuc7r69bofu }
