# Shared settings of this folder. Committed with the project.
id: 03g21y6y2sp0bluui70be0633
name: "Console client"
kind: adp/application-console-csharp@0.0.1
accepts: [adp/source-csharp, adp/structure-group]
children:
  - { id: 1s4ecixe8c6riuex7x39fsega, file: Program.cs, name: "Program", kind: adp/source-csharp@0.0.1 }
  - { id: bujak1ummwt4y3g6fmrmakilg, folder: Commands }
  - { id: 7r3fqlkty61hbhmju2ydqtwwt, folder: Client }
canvas:
  - { from: 1s4ecixe8c6riuex7x39fsega, to: bujak1ummwt4y3g6fmrmakilg }
  - { from: bujak1ummwt4y3g6fmrmakilg, to: 7r3fqlkty61hbhmju2ydqtwwt }
