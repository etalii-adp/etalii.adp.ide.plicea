# Shared settings of this folder. Committed with the project.
id: 3152whfu0xtr2tm01egsotwn2
name: "Alarms"
kind: adp/structure-group@0.0.1
accepts: [adp/source-rust, adp/structure-group]
children:
  - { id: 4nveytmu7p7sv24wvnkhjdnk7, file: alarm.rs, name: "alarm", kind: adp/source-rust@0.0.1 }
  - { id: 5gb6n5lp8lyvnhbn391tb71lk, file: mod.rs, name: "mod", kind: adp/source-rust@0.0.1 }
  - { id: cxy10hitv7btk4aq10hp75rnk, file: watch.rs, name: "watch", kind: adp/source-rust@0.0.1 }
canvas:
  - { place: 4nveytmu7p7sv24wvnkhjdnk7, x: 0, y: 0 }
  - { place: 5gb6n5lp8lyvnhbn391tb71lk, x: 255, y: 0 }
  - { place: cxy10hitv7btk4aq10hp75rnk, x: 510, y: 0 }
