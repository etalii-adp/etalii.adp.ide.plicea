id: 1ed7zg1kzwnaw511br7rhzwsr
name: "Morning round"
kind: adp/scene-story@0.0.1
story: 1
scene: "riverside-substation.usda"
shots:
  - { id: 08e8c2ino7sgn7swy7ugb4x6r, name: "Arrival at the gate", camera: "/Substation/GateCamera", from: 0, seconds: 4, caption: "Riverside substation feeds the eastern ring of the Atlas grid." }
  - { id: 9x6w6i9vl0xtu9wzagtgmsrm2, name: "Transformer T1", camera: "/Substation/TransformerCamera", from: 0, seconds: 5, caption: "Transformer T1 runs warm: the fan of its cooling is due for replacement." }
  - { id: 1buly4m8l9idih6qg9kopwj4f, name: "Inspection flight", camera: "/Substation/OverviewCamera", from: 0, to: 96, seconds: 6, caption: "Every morning the drone flies along the busbar." }
  - { id: bg955766ts5vfqulv2p6kxssw, name: "Breaker Q2 trips", camera: "/Substation/BreakerCamera", from: 96, seconds: 4, caption: "Breaker Q2 tripped at 06:12, and bay 2 is isolated." }
interactions:
  - { id: 5hl9yenkz088tg4cu06ih5wes, name: "Open transformer T1", on: "/Substation/Transformer_T1", does: go, shot: 9x6w6i9vl0xtu9wzagtgmsrm2 }
  - { id: 6r7zanfgku3k9hs8rxf1nm93i, name: "Open breaker Q2", on: "/Substation/Breaker_Q2", does: go, shot: bg955766ts5vfqulv2p6kxssw }
  - { id: 309man1bi1ymhzi32ocg6430z, name: "Ask the drone", on: "/Substation/InspectionDrone", does: say, text: "Inspection drone 7, battery at 82%." }
  - { id: d9scfv10y7fpqm8bgey0y3sp1, name: "Ask what the crates hold", on: "/Substation/SpareParts", does: say, text: "Spare bushings and a fan motor, delivered on Monday." }
effects:
  - { id: 61uyd1mi0kjwcv4bntksz16ty, name: "Warm cooling", kind: smoke, on: "/Substation/CoolingFan_T1", size: 0.6, shots: [9x6w6i9vl0xtu9wzagtgmsrm2] }
  - { id: 5e2l1hfhh229oo3jihx6ts9wy, name: "Transformer in view", kind: glow, on: "/Substation/Transformer_T1", color: "#ffb347", shots: [9x6w6i9vl0xtu9wzagtgmsrm2] }
  - { id: 88j5hmowwdzgo68zyyy6bq5jp, name: "Arcing contact", kind: sparks, on: "/Substation/Breaker_Q2", shots: [bg955766ts5vfqulv2p6kxssw] }
  - { id: ertt43ug8yhfqtco9ktds08u9, name: "Tripped breaker", kind: pulse, on: "/Substation/Breaker_Q2", shots: [bg955766ts5vfqulv2p6kxssw] }
