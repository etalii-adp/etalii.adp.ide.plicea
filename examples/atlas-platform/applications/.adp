# Shared settings of this folder. Committed with the project.
id: 7j45j3gs9zkakps1c0mttrkbg
name: "Applications"
kind: adp/structure-area@0.0.1
icon: monitor
accepts: [adp/code-net-solution, adp/code-net-project, adp/code-net-packages, adp/code-nodejs-solution, adp/code-nodejs-project, adp/code-rust-solution, adp/code-rust-project, adp/code-python-solution, adp/code-python-project, adp/application-project-python, adp/structure-group]
children:
  - { id: 03g21y6y2sp0bluui70be0633, folder: Atlas.ConsoleClient }
  - { id: 9qzh3rt1gjq5twle67qy2mqbs, folder: Atlas.Grid }
  - { id: d20wftd2bwk4akiko70vgme8y, folder: outage-dashboard }
  - { id: b8my2aljerw5ijq9ad5u1y0as, folder: smart-meter-hub }
  - { id: b6j48d9xl8cbwqd4iq2u5ooy0, folder: load-forecast-studio }
  - { id: 1h44j3gisyodh5ynivvchtoyi, folder: reading-collector }
canvas:
  - { place: 03g21y6y2sp0bluui70be0633, x: 0, y: 0 }
  - { place: d20wftd2bwk4akiko70vgme8y, x: 255, y: 0 }
  - { place: b8my2aljerw5ijq9ad5u1y0as, x: 255, y: 190 }
  - { place: 9qzh3rt1gjq5twle67qy2mqbs, x: 510, y: 0 }
  - { place: b6j48d9xl8cbwqd4iq2u5ooy0, x: 0, y: 190 }
  - { place: 1h44j3gisyodh5ynivvchtoyi, x: 510, y: 190 }
  - { from: 03g21y6y2sp0bluui70be0633, to: d20wftd2bwk4akiko70vgme8y }
  - { from: 03g21y6y2sp0bluui70be0633, to: b8my2aljerw5ijq9ad5u1y0as }
