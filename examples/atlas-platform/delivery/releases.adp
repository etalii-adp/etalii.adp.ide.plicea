id: 9k9gy7rmnio59la2z1klawthc
name: "Releases"
kind: adp/knowledge-designer@0.0.1
properties:
  - { id: b9tdz585ueiuvicjq231nzp7u, name: "Release", type: text, title: true }
  - { id: 9ko3wd6c4snzj345osn3vp5n2, name: "Date", type: date }
  - { id: 17c8y0ozpcsdmdlz2fgvkif0c, name: "State", type: selection, options: [{ id: 1xpcpjsxttxsj21mgvvi42s7s, name: "Released", colour: green }, { id: 6lxinja8ykec67sxru2eubqda, name: "In progress", colour: blue }, { id: 9tnbtn7tbefqxy0vpe6ko1zc2, name: "Planned" }] }
  - { id: eoxxsz8jk41kgbi7ekostjtuf, name: "Brings", type: text }
  - { id: abmh4horke1frya4ta9ld8p3a, name: "Comes after", type: relation }
  - { id: 4r9wjm4vc5g76kze2iw5wx1og, name: "Checked with", type: link }
  - { id: 5nanyjkeqsiidzjmzin8khily, name: "Goes out through", type: link }
views:
  - { id: e4zkcbpbp8g0au5ha2kkzakfv, name: "All releases", columns: [{ property: b9tdz585ueiuvicjq231nzp7u, calculate: count-all }, { property: 9ko3wd6c4snzj345osn3vp5n2, calculate: date-range }, { property: 17c8y0ozpcsdmdlz2fgvkif0c, calculate: count-unique }, { property: eoxxsz8jk41kgbi7ekostjtuf, width: 360, wrap: true }], sorts: [{ property: 9ko3wd6c4snzj345osn3vp5n2 }] }
  - { id: ezrcghszjy6qrdkepe0aawg0r, name: "Still to come", columns: [{ property: b9tdz585ueiuvicjq231nzp7u, calculate: count-all }, { property: 9ko3wd6c4snzj345osn3vp5n2, calculate: earliest }, { property: 17c8y0ozpcsdmdlz2fgvkif0c, calculate: count-unique }, { property: eoxxsz8jk41kgbi7ekostjtuf, width: 360, wrap: true }], sorts: [{ property: 9ko3wd6c4snzj345osn3vp5n2 }], filter: [{ property: 17c8y0ozpcsdmdlz2fgvkif0c, operator: is-not, option: 1xpcpjsxttxsj21mgvvi42s7s }] }
rows:
  - { id: 4puetqz73pfts45hdcamke73t, cells: [{ property: b9tdz585ueiuvicjq231nzp7u, text: "0.7.0" }, { property: 9ko3wd6c4snzj345osn3vp5n2, date: "2026-09-22" }, { property: 17c8y0ozpcsdmdlz2fgvkif0c, option: 1xpcpjsxttxsj21mgvvi42s7s }, { property: eoxxsz8jk41kgbi7ekostjtuf, text: "Smart meter readings in Bronze, and the first dashboard" }, { property: 4r9wjm4vc5g76kze2iw5wx1og, item: 9dkq7y9joxr7brzyevcz9l0p6 }] }
  - { id: 3rlfae4jfskee30sw3fydte0i, cells: [{ property: b9tdz585ueiuvicjq231nzp7u, text: "0.8.0" }, { property: 9ko3wd6c4snzj345osn3vp5n2, date: "2026-11-10" }, { property: 17c8y0ozpcsdmdlz2fgvkif0c, option: 1xpcpjsxttxsj21mgvvi42s7s }, { property: eoxxsz8jk41kgbi7ekostjtuf, text: "The release pipelines to staging and production" }, { property: abmh4horke1frya4ta9ld8p3a, rows: [{ row: 4puetqz73pfts45hdcamke73t }] }, { property: 4r9wjm4vc5g76kze2iw5wx1og, item: 9dkq7y9joxr7brzyevcz9l0p6 }, { property: 5nanyjkeqsiidzjmzin8khily, item: 8cbhy6xl3l7pgfymg6tqmq2gj }] }
  - { id: 8b8tb3v0tvz8ijjz2o3wgxlis, cells: [{ property: b9tdz585ueiuvicjq231nzp7u, text: "0.9.0" }, { property: 9ko3wd6c4snzj345osn3vp5n2, date: "2026-12-15" }, { property: 17c8y0ozpcsdmdlz2fgvkif0c, option: 6lxinja8ykec67sxru2eubqda }, { property: eoxxsz8jk41kgbi7ekostjtuf, text: "The outage map, tariff classes and a load forecast that is tested against 2025" }, { property: abmh4horke1frya4ta9ld8p3a, rows: [{ row: 3rlfae4jfskee30sw3fydte0i }] }, { property: 4r9wjm4vc5g76kze2iw5wx1og, item: 9dkq7y9joxr7brzyevcz9l0p6 }, { property: 5nanyjkeqsiidzjmzin8khily, item: 8cbhy6xl3l7pgfymg6tqmq2gj }] }
  - { id: cu55d5kx207pbrv4cs0pmisc5, cells: [{ property: b9tdz585ueiuvicjq231nzp7u, text: "1.0.0" }, { property: 9ko3wd6c4snzj345osn3vp5n2, date: "2027-02-16" }, { property: 17c8y0ozpcsdmdlz2fgvkif0c, option: 9tnbtn7tbefqxy0vpe6ko1zc2 }, { property: eoxxsz8jk41kgbi7ekostjtuf, text: "Customers report an outage themselves, and an agent sorts what comes in" }, { property: abmh4horke1frya4ta9ld8p3a, rows: [{ row: 8b8tb3v0tvz8ijjz2o3wgxlis }] }] }
