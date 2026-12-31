# Shared settings of this folder. Committed with the project.
id: 7j45j3gs9zkakps1c0mttrkbg
name: "Applications"
kind: adp/structure-area@0.0.1
icon: monitor
accepts: [adp/code-dotnet-solution, adp/code-dotnet-project, adp/code-dotnet-packages, adp/code-nodejs-solution, adp/code-nodejs-project, adp/code-rust-solution, adp/code-rust-project, adp/code-python-solution, adp/code-python-project, adp/structure-group]
children:
  - { id: 7uc1p6dy7rbri694qbtq4zc72, folder: grid-operator-console }
  - { id: b54v88xchl1skjn36p3c7o4s5, folder: grid-loss-explorer }
  - { id: 9g9yojlv5c1wkw4utajh4wged, folder: outage-dashboard }
  - { id: cmg18j3ltu47gpg4hivaysvna, folder: smart-meter-hub }
  - { id: b0ntvnppfmphebsj5qq30ztqg, folder: load-forecast-studio }
  - { id: ewzopkzrqvtap8wtpf2cmxldk, folder: reading-collector }
canvas:
  - { place: 7uc1p6dy7rbri694qbtq4zc72, x: 0, y: 0 }
  - { place: 9g9yojlv5c1wkw4utajh4wged, x: 255, y: 0 }
  - { place: cmg18j3ltu47gpg4hivaysvna, x: 255, y: 190 }
  - { place: b54v88xchl1skjn36p3c7o4s5, x: 510, y: 0 }
  - { place: b0ntvnppfmphebsj5qq30ztqg, x: 0, y: 190 }
  - { place: ewzopkzrqvtap8wtpf2cmxldk, x: 510, y: 190 }
  - { from: 7uc1p6dy7rbri694qbtq4zc72, to: 9g9yojlv5c1wkw4utajh4wged }
  - { from: 7uc1p6dy7rbri694qbtq4zc72, to: cmg18j3ltu47gpg4hivaysvna }
