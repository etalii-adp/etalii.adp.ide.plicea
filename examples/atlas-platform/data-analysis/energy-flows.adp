id: 3l3zu1hu5gqhvpts2aioclwhp
name: "Energy flows"
kind: adp/process-sankey@0.0.1
sankey: 1
format: "{value} GWh"
flow-color: "source"
nodes:
  - { id: ekynq2yeoj8vio46eg4mdzvlg, name: "Offshore wind", color: teal, description: "The wind farms at sea the utility buys from." }
  - { id: 9mrvwbi2lwjo5y6lbqka8fz62, name: "Onshore wind", color: teal }
  - { id: 7vv1epfia02zrjlqnq3ez0zcs, name: Solar, color: yellow, note: "a third on roofs" }
  - { id: 5wnllhsalcjrv9qjy8ctll02a, name: Gas, color: orange }
  - { id: 4pi4420bzlaplarn7ud32aw71, name: Biomass, color: green }
  - { id: 7u62gd84shnjqfnppmunq6pou, name: Imports, color: slate, description: "Bought over the interconnectors." }
  - { id: 1ul78h440sphca9gycqb3pv70, name: "Thermal generation", color: orange, description: "The plants that burn gas and biomass, most of them with heat for the district." }
  - { id: ewjc85kskjsmv4m8ksk4tunfv, name: "Transmission grid", color: blue }
  - { id: d7q27xus2dz6erz36090os60o, name: "District heat", color: red }
  - { id: 86n14ui0rg43a5ztnyjpbdh5u, name: "Distribution grid", color: blue, note: "the low and medium voltage" }
  - { id: 675zm91c29jpvygcf73qahukm, name: Homes, color: purple }
  - { id: 5ri0acgqhklpfmflpgr66xhcd, name: Businesses, color: purple }
  - { id: bmstemyr8gjbu8g1zmf05u8ec, name: "Large industry", color: purple, description: "Connected to the transmission grid itself." }
  - { id: d55vvkqxjy7q810u139g5innr, name: "Heat pumps", color: pink }
  - { id: 6tb4j9mv41j43tlhnk2vuv6hd, name: "EV charging", color: lime, note: "doubles every three years" }
  - { id: bzhiti5mwa9iip41u3y7d997p, name: "Public services", color: purple }
  - { id: 1ffcxxda04f1df11b58scn1yo, name: Exports, color: slate }
  - { id: 0c5qh9tv7j0pl8kpemkr05lg8, name: Losses, color: grey, description: "What is lost in conversion and on the way." }
flows:
  - { id: 3hey936ayf4hjqb6p7z34cqd1, from: ekynq2yeoj8vio46eg4mdzvlg, to: ewjc85kskjsmv4m8ksk4tunfv, value: 4200 }
  - { id: 1ukp7laep0x46u78j6emar3ha, from: 9mrvwbi2lwjo5y6lbqka8fz62, to: ewjc85kskjsmv4m8ksk4tunfv, value: 2600 }
  - { id: 6510piyxd38vptu8izcaoqq40, from: 7vv1epfia02zrjlqnq3ez0zcs, to: ewjc85kskjsmv4m8ksk4tunfv, value: 1300 }
  - { id: ep2kysap62xevad4ka39xtb4n, from: 7vv1epfia02zrjlqnq3ez0zcs, to: 675zm91c29jpvygcf73qahukm, value: 600, description: "Used under the roof it was made on." }
  - { id: 9ppb3jat0d795l56x4jrve1rj, from: 5wnllhsalcjrv9qjy8ctll02a, to: 1ul78h440sphca9gycqb3pv70, value: 3100 }
  - { id: ebutiqhphfrhbzk4dzs2116u7, from: 4pi4420bzlaplarn7ud32aw71, to: 1ul78h440sphca9gycqb3pv70, value: 700 }
  - { id: a03zb08wb1j56d2rm961etguw, from: 7u62gd84shnjqfnppmunq6pou, to: ewjc85kskjsmv4m8ksk4tunfv, value: 1500 }
  - { id: egugvazke3me9xuu6knlk47f3, from: 1ul78h440sphca9gycqb3pv70, to: ewjc85kskjsmv4m8ksk4tunfv, value: 1750 }
  - { id: 2p9tmelxlkknohgga8a8asq88, from: 1ul78h440sphca9gycqb3pv70, to: d7q27xus2dz6erz36090os60o, value: 900 }
  - { id: dkegp3sl6y1bhhqi4nqrq5z6l, from: 1ul78h440sphca9gycqb3pv70, to: 0c5qh9tv7j0pl8kpemkr05lg8, value: 1150, description: "Heat that no one uses." }
  - { id: 6v47r0veda3nhgyu3gwevnm4c, from: ewjc85kskjsmv4m8ksk4tunfv, to: 86n14ui0rg43a5ztnyjpbdh5u, value: 9300 }
  - { id: 8vlodizf5570ibamhr9q7qitq, from: ewjc85kskjsmv4m8ksk4tunfv, to: bmstemyr8gjbu8g1zmf05u8ec, value: 1500 }
  - { id: 0bwhvo9zf46x2ynn9wey76ay8, from: ewjc85kskjsmv4m8ksk4tunfv, to: 1ffcxxda04f1df11b58scn1yo, value: 300 }
  - { id: brk1dmjqilu310rcqj5e39vmf, from: ewjc85kskjsmv4m8ksk4tunfv, to: 0c5qh9tv7j0pl8kpemkr05lg8, value: 250 }
  - { id: culaykqfy3p7i6adpf6lqgzfs, from: d7q27xus2dz6erz36090os60o, to: 675zm91c29jpvygcf73qahukm, value: 550 }
  - { id: 3wwobx3rup34ymnahxcze3svd, from: d7q27xus2dz6erz36090os60o, to: 5ri0acgqhklpfmflpgr66xhcd, value: 350 }
  - { id: enymu4b3aac15ohdf7z3tks1x, from: 86n14ui0rg43a5ztnyjpbdh5u, to: 675zm91c29jpvygcf73qahukm, value: 3400 }
  - { id: 47hmmfkyu3lk5tw9517e26ejs, from: 86n14ui0rg43a5ztnyjpbdh5u, to: 5ri0acgqhklpfmflpgr66xhcd, value: 3000 }
  - { id: 5drdg95udp0d9a61r3cjx3hsz, from: 86n14ui0rg43a5ztnyjpbdh5u, to: d55vvkqxjy7q810u139g5innr, value: 1100 }
  - { id: d8krcdx1freltgtfrvfo4zfd6, from: 86n14ui0rg43a5ztnyjpbdh5u, to: 6tb4j9mv41j43tlhnk2vuv6hd, value: 900, step: 50 }
  - { id: 7bxk7ihciktwmtehdl1uy0g81, from: 86n14ui0rg43a5ztnyjpbdh5u, to: bzhiti5mwa9iip41u3y7d997p, value: 600 }
  - { id: cod1ssg0zgscpnr6lo635osq1, from: 86n14ui0rg43a5ztnyjpbdh5u, to: 0c5qh9tv7j0pl8kpemkr05lg8, value: 300 }
