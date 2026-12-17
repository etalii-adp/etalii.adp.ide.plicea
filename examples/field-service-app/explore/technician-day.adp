id: o2hha3xqlpbgje0pukronkd32
name: "A technician's day"
kind: adp/knowledge-scribbles@0.0.1
objects:
  - { id: 2un4e3s18v5igxmr19rhlxjli, type: text, order: 1, x: 40, y: 30, text: "A day in the van", font: hand, textSize: 32 }
  - { id: 269amfkz31we5qxa7qoamm5ru, type: shape, order: 2, x: 60, y: 130, width: 60, height: 100, primitive: people/person, fill: grey }
  - { id: 6rllu5wztu72gan00jyjf7kat, type: text, order: 3, x: 44, y: 244, text: "Depot, 7:30", font: mono, textSize: 12 }
  - { id: cwbci6m9854r15qu15i2062zb, type: shape, order: 4, x: 200, y: 140, width: 150, height: 80, primitive: basic/rounded-rectangle, fill: blue, text: "Offline planning", weight: semibold }
  - { id: 9bkz8boqc2yc1vv6tec89c7bp, type: shape, order: 5, x: 430, y: 130, width: 100, height: 100, primitive: people/meter, fill: yellow }
  - { id: a5dczsjpp40rgmy35kt21ubpn, type: shape, order: 6, x: 540, y: 120, width: 46, height: 46, primitive: symbols/warning, fill: orange }
  - { id: ayuzx28o1m3ilewqxkga6ky8u, type: text, order: 7, x: 420, y: 244, text: "Cellar, no signal", font: mono, textSize: 12 }
  - { id: 7ci13rg3pjl7ev32rauw2nytq, type: shape, order: 8, x: 620, y: 300, width: 150, height: 80, primitive: flowchart/process, fill: teal, text: "Sync queue", weight: semibold }
  - { id: bc4fsfx5va1vefasbrcar0xnx, type: shape, order: 9, x: 880, y: 285, width: 90, height: 110, primitive: people/server, text: "Planning service", textSize: 12 }
  - { id: 1tqmpo6l8t9gjkei5ksz8ga8v, type: line, order: 10, from: { object: 269amfkz31we5qxa7qoamm5ru, anchor: right, x: 120, y: 180 }, to: { object: cwbci6m9854r15qu15i2062zb, anchor: left, x: 200, y: 180 }, end: arrow }
  - { id: 8ybt36k9d348gtalpe7o25slv, type: line, order: 11, from: { object: cwbci6m9854r15qu15i2062zb, anchor: right, x: 350, y: 180 }, to: { object: 9bkz8boqc2yc1vv6tec89c7bp, anchor: left, x: 430, y: 180 }, end: arrow, colour: blue }
  - { id: 75tfxkpl73vnaudf4gj73d38f, type: line, order: 12, route: curve, from: { object: 9bkz8boqc2yc1vv6tec89c7bp, anchor: bottom, x: 480, y: 230 }, to: { object: 7ci13rg3pjl7ev32rauw2nytq, anchor: left, x: 620, y: 340 }, end: open-arrow, dash: dashed, colour: teal }
  - { id: 14cajdvv693093o6rxqcfvdhh, type: line, order: 13, from: { object: 7ci13rg3pjl7ev32rauw2nytq, anchor: right, x: 770, y: 340 }, to: { object: bc4fsfx5va1vefasbrcar0xnx, anchor: left, x: 880, y: 340 }, end: arrow, colour: green }
  - { id: 6rpsjulryhy8ziiu60qi4wjcv, type: text, order: 14, x: 772, y: 312, text: "back in reach", textSize: 12, colour: green }
  - { id: 1strj12utzwduxvlq1ewvr2s7, type: shape, order: 15, x: 600, y: 40, width: 170, height: 90, primitive: callouts/speech, text: "Which part did\nthe visit need?", font: hand, textSize: 14 }
  - { id: 9xgn1iptwv1pyoattlxcjkjo3, type: line, order: 16, route: curve, from: { object: 1strj12utzwduxvlq1ewvr2s7, anchor: left, x: 600, y: 85 }, to: { x: 530, y: 140 }, end: arrow }
  - { id: b4oqb0qh3bde1tsnjn8zftuif, type: text, order: 17, x: 120, y: 330, width: 220, height: 110, form: memo, fill: yellow, text: "Nothing waits on the network. Everything waits on the device.", textSize: 14 }
  - { id: bpm7sjxfkhk3kgi3au3mmadf1, type: stroke, order: 0, x: 39.6, y: 69.8, width: 237.5, height: 3.7, pen: highlighter, size: 16, colour: yellow, points: [0, 1.6, 14.7, 2.2, 28.4, 3.2, 41.5, 3.7, 55.4, 3.4, 69.5, 2.4, 84.2, 2.9, 97.6, 1.2, 112.6, 1.7, 126.5, 0.5, 141.3, 0, 155.1, 0.8, 167.6, 1.1, 182, 3, 195.7, 3.3, 210.6, 3.4, 224.4, 2.9, 237.5, 2.9] }
  - { id: 6rupkk2dhlmg8szdskze66b33, type: stroke, order: 18, x: 90, y: 265.1, width: 420, height: 29, pen: pencil, dash: dashed, size: 3, colour: blue, points: [0, 15.7, 20, 22.8, 40, 27.5, 60, 28.6, 80, 23.1, 100, 14.4, 120, 8.1, 140, 2.5, 160, 0.5, 180, 6.7, 200, 14.6, 220, 24.3, 240, 29, 260, 27.6, 280, 25.6, 300, 14.1, 320, 7, 340, 2.9, 360, 0, 380, 6, 400, 12.2, 420, 23] }
  - { id: 6a3hd0dlfg4hp126v1vn3b2ql, type: stroke, order: 19, x: 534, y: 113.8, width: 59.8, height: 60.5, pen: marker, size: 3, colour: red, points: [59.8, 29.4, 57.9, 40.1, 50.8, 50.7, 40.8, 56.8, 30.1, 60.5, 17.5, 57.4, 6.5, 51, 1.8, 42.2, 0, 28.5, 1, 18.2, 6.4, 7.9, 16.6, 0.3, 27.7, 0, 39.4, 0.7, 49.9, 9.1, 55.5, 17.6, 59.2, 30.3, 57.7, 41.8] }
  - { id: 8w01b640laoqigg6l3zvv8mq4, type: text, order: 20, x: 300, y: 300, text: "the route of the day", textSize: 12, colour: blue }
