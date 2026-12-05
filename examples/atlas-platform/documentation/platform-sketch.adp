id: 7q2m9x4k0c5v8b1n6z3w0s4d2
name: "Platform sketch"
kind: adp/knowledge-scribbles@0.0.1
objects:
  - { id: vusgycxda6, type: text, order: 1, x: 64, y: 37, text: "Atlas Platform: from the meter to the portal", font: rounded, textSize: 24, weight: semibold }
  - { id: vc97pnmf20, type: shape, order: 2, x: 54, y: 134, width: 100, height: 100, primitive: people/meter, fill: yellow }
  - { id: 41kxk64hr4, type: shape, order: 3, x: 179, y: 154, width: 120, height: 60, primitive: arrows/right, fill: orange, colour: orange, text: "every\n15 min", textSize: 12, weight: semibold }
  - { id: 8fgrz6u3q6, type: shape, order: 4, x: 334, y: 149, width: 120, height: 70, primitive: flowchart/process, fill: blue, text: "Ingestion", weight: semibold }
  - { id: ihsgqq0tx6, type: shape, order: 5, x: 514, y: 139, width: 120, height: 90, primitive: flowchart/decision, text: "Valid?", textSize: 14 }
  - { id: 6e566ak5fp, type: shape, order: 6, x: 699, y: 134, width: 90, height: 100, primitive: flowchart/database, fill: teal, text: "Readings", textSize: 14 }
  - { id: 7je9vjq678, type: shape, order: 7, x: 854, y: 144, width: 120, height: 80, primitive: basic/rounded-rectangle, fill: green, text: "Portal", weight: semibold }
  - { id: y3h5s7dx35, type: shape, order: 8, x: 529, y: 334, width: 90, height: 80, primitive: symbols/warning, fill: yellow, colour: red }
  - { id: w9rmuqggys, type: shape, order: 9, x: 364, y: 324, width: 60, height: 100, primitive: people/person, fill: grey }
  - { id: c4m10iq4vz, type: shape, order: 10, x: 689, y: 326, width: 110, height: 96, primitive: basic/hexagon, fill: purple, text: "Forecast", textSize: 14 }
  - { id: 33wfmnuvek, type: shape, order: 11, x: 854, y: 334, width: 120, height: 80, primitive: people/laptop, fill: grey }
  - { id: 637p918udy, type: shape, order: 12, x: 529, y: 509, width: 90, height: 110, primitive: people/server }
  - { id: wjhuaeem0x, type: shape, order: 13, x: 684, y: 524, width: 120, height: 80, primitive: flowchart/document, text: "Daily\nreport", font: serif, textSize: 14 }
  - { id: a4j1b09xeg, type: shape, order: 14, x: 124, y: 334, width: 140, height: 100, primitive: callouts/rounded-speech, dash: dashed, colour: green, text: "Gaps are filled\nfrom the days\nbefore", font: hand, textSize: 12 }
  - { id: b1w35xpgu5, type: text, order: 15, x: 60, y: 247.3, text: "Smart meters", textSize: 14 }
  - { id: ye5lovvwzk, type: text, order: 16, x: 364, y: 437.3, text: "Operator", textSize: 14 }
  - { id: ohfv685k7m, type: text, order: 17, x: 882, y: 427.3, text: "Customer", textSize: 14 }
  - { id: lmgedwinx6, type: text, order: 18, x: 524, y: 631.3, text: "Weather feed", font: mono, textSize: 14 }
  - { id: vfjgoz4h0c, type: line, order: 19, from: { object: 8fgrz6u3q6, anchor: right, x: 454, y: 184 }, to: { object: ihsgqq0tx6, anchor: left, x: 514, y: 184 }, end: arrow }
  - { id: muqhc32mes, type: line, order: 20, from: { object: ihsgqq0tx6, anchor: right, x: 634, y: 184 }, to: { object: 6e566ak5fp, anchor: left, x: 699, y: 184 }, end: arrow, colour: green, text: "yes" }
  - { id: sm29i7igty, type: line, order: 21, from: { object: 6e566ak5fp, anchor: right, x: 789, y: 184 }, to: { object: 7je9vjq678, anchor: left, x: 854, y: 184 }, end: triangle }
  - { id: bobzt9c8fe, type: line, order: 22, from: { object: ihsgqq0tx6, anchor: bottom, x: 574, y: 229 }, to: { object: y3h5s7dx35, anchor: top, x: 574, y: 334 }, begin: dot, end: arrow, dash: dashed, colour: red, text: "no" }
  - { id: la9cefsai9, type: line, order: 23, route: curve, from: { object: y3h5s7dx35, anchor: left, x: 551.5, y: 374 }, to: { object: w9rmuqggys, anchor: right, x: 424, y: 394 }, end: arrow, colour: red }
  - { id: mcvx7ji5fx, type: line, order: 24, from: { object: 6e566ak5fp, anchor: bottom, x: 744, y: 234 }, to: { object: c4m10iq4vz, anchor: top, x: 744, y: 326 }, begin: diamond, end: open-arrow, colour: teal }
  - { id: 0rolxzn61t, type: line, order: 25, route: rounded, from: { object: 7je9vjq678, anchor: bottom, x: 914, y: 224 }, to: { object: 33wfmnuvek, anchor: top, x: 914, y: 334 }, begin: dot, end: triangle }
  - { id: 8obcoe671i, type: line, order: 26, route: rounded, from: { object: 637p918udy, anchor: right, x: 619, y: 564 }, to: { object: c4m10iq4vz, anchor: left, x: 689, y: 374 }, end: arrow, dash: dash-dot, colour: purple, text: "hourly" }
  - { id: cqdvxazyll, type: line, order: 27, from: { object: c4m10iq4vz, anchor: bottom, x: 744, y: 422 }, to: { object: wjhuaeem0x, anchor: top, x: 744, y: 524 }, begin: bar, dash: dotted }
  - { id: cxt18d2aor, type: line, order: 28, route: angled, from: { object: wjhuaeem0x, anchor: right, x: 804, y: 560 }, to: { x: 924, y: 634 }, end: bar, dash: dashed, colour: grey }
  - { id: rnq3r0h76n, type: text, order: 29, x: 936, y: 625.3, text: "later: tariffs", textSize: 14, italic: true, colour: grey }
  - { id: a0gy4ys0hh, type: stroke, order: 30, x: 311.5, y: 132.8, width: 165.9, height: 104.5, pen: pencil, size: 3, colour: red, points: [12.7, 14.3, 36.7, 7.4, 63.3, 1.5, 76.4, 0.2, 101.8, 0, 129, 1.9, 146.4, 6.4, 154.8, 10.8, 159.9, 15, 162.9, 20.3, 164.7, 26.2, 165.9, 51.2, 165.3, 64, 163.9, 77.5, 161.3, 83.6, 157.5, 88.8, 152.2, 92.8, 144.1, 96.8, 133.3, 99.8, 108, 103.8, 76.5, 104.5, 43.9, 102.1, 31.5, 100.4, 20.6, 97.7, 11.9, 94.2, 7.2, 89.1, 3.9, 83.5, 0.2, 70.8, 0, 51.2, 1.5, 38, 5.7, 24.4, 13.7, 8.7, 19.3, 4.1, 25.3, 2.2, 34.7, 1.9] }
  - { id: 0ahhxxsyph, type: stroke, order: 31, x: 964.2, y: 110, width: 35.8, height: 31.5, size: 3, colour: green, points: [0, 17.8, 11.6, 30.6, 12.4, 31.5, 13, 30.4, 14.8, 27.1, 35.8, 0] }
  - { id: cfy40bxwe0, type: stroke, order: 0, x: 64, y: 51.1, width: 526, height: 5.4, pen: highlighter, size: 16, colour: yellow, points: [0, 1.6, 12.1, 2.9, 60.5, 2.4, 108.8, 5.4, 120.9, 4.4, 139.1, 4.8, 151.2, 4.1, 169.3, 5.4, 199.5, 5.4, 211.6, 3.9, 247.9, 3.5, 260, 4.8, 302.3, 2.7, 356.8, 5, 368.8, 3.7, 429.3, 3.8, 447.4, 2.9, 465.5, 0.9, 495.8, 0.3, 513.9, 1, 526, 0] }
  - { id: 9rmvjhk714, type: stroke, order: 32, x: 57.9, y: 268.6, width: 94.1, height: 3.8, pen: marker, size: 4, colour: orange, points: [0, 2.2, 23.1, 2.3, 40.4, 3.8, 64.1, 2.9, 94.1, 0] }
