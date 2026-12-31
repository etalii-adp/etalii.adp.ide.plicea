id: 1cp4di0iymviluqyizjcac06a
name: "Which gauge answers"
kind: adp/code-dotnet-project-structure@0.0.1
elements:
  - { id: 24lp86dbwbw68daczhqxd4wxt, x: -326, y: -327, is: type, type: Ferry.Harbour.DepthCheck, form: class, file: DepthCheck.cs, width: 200, height: 94 }
  - { id: 3qszja3239gxomqm3aw4ejypz, x: -97, y: -319, is: type, type: Ferry.Harbour.IDepthGauge, form: interface, file: IDepthGauge.cs, width: 200, height: 77 }
  - { id: dw1ydij9uh5z1tlm1f32aaphf, x: 192, y: -435, is: type, type: Ferry.Harbour.FloatGauge, form: class, file: FloatGauge.cs, width: 200, height: 77 }
  - { id: 00ccniuro0vqwdqgo2ueaqqay, x: 178, y: -203, is: type, type: Ferry.Harbour.RadarGauge, form: class, file: RadarGauge.cs, width: 200, height: 77 }
  - { id: 5fkhn4gjb07kbslmjw2fw0ycv, x: -560, y: -110, is: note, text: "", of: 6idw8my96ptjg3u11iz8zii69, colour: yellow, width: 220, height: 150, author: Agent, addedAt: "2026-12-27T22:09:31.086Z" }
relations:
  - { id: 4v37nx9xci5v4t0tuaabmnd01, from: 24lp86dbwbw68daczhqxd4wxt, to: 3qszja3239gxomqm3aw4ejypz, fromAnchor: right, toAnchor: left }
  - { id: b5qsylso7t1vyxbzdomw2ri6s, from: dw1ydij9uh5z1tlm1f32aaphf, to: 3qszja3239gxomqm3aw4ejypz, fromAnchor: left, toAnchor: right }
  - { id: 3eg273g5esycxfqcsc45ddh4o, from: 00ccniuro0vqwdqgo2ueaqqay, to: 3qszja3239gxomqm3aw4ejypz, fromAnchor: left, toAnchor: right }
