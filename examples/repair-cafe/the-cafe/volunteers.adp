id: 2m50czdg48tl0ze8gvrz1aw0n
name: "Volunteers"
kind: adp/knowledge-designer@0.0.1
activeView: e9aoyw0856u21b3ify6xbknyq
properties:
  - { id: avjk16b3imom0lhim6oe0tv8h, name: "Name", type: text, title: true }
  - { id: cbudvisc0jdvyu68r49k5piln, name: "Can do", type: multipleSelection, options: [{ id: c6296tgw9h8soyd5poma3kpkj, name: "Electronics" }, { id: a4cefr65qq93fk99x33n6k2zc, name: "Sewing" }, { id: 76lmycnh8ik2jny339g13jpf0, name: "Wood" }, { id: 3b9cy5gfva6swlsu2sjvbftwr, name: "Mechanics" }] }
  - { id: 18dclq6ggeuomrkpyflj5djf6, name: "Here on Saturday", type: checkbox }
  - { id: 68u18qioyloaa7zmbr77iniqz, name: "Repairs", type: relation, target: 4jzlhbqu20id5rjd4j67nlevy }
  - { id: cqpm52e6w97qhbtlpyzuufeq1, name: "Hours given", type: rollup, via: 68u18qioyloaa7zmbr77iniqz, shows: 8ey0xnt42huxwjzytchsoqagt, calculate: sum }
views:
  - { id: 6yugl52vseald8n3o1x9rlx07, name: "All" }
  - { id: e9aoyw0856u21b3ify6xbknyq, name: "Toaster on Saturday", filter: [{ property: cbudvisc0jdvyu68r49k5piln, operator: contains, options: [{ option: c6296tgw9h8soyd5poma3kpkj }] }, { property: 18dclq6ggeuomrkpyflj5djf6, operator: is-checked }] }
rows:
  - { id: d1r70binkp685w09vwd2t4w90, cells: [{ property: avjk16b3imom0lhim6oe0tv8h, text: "Noor" }, { property: 18dclq6ggeuomrkpyflj5djf6, checked: true }, { property: cbudvisc0jdvyu68r49k5piln, options: [{ option: c6296tgw9h8soyd5poma3kpkj }] }, { property: 68u18qioyloaa7zmbr77iniqz, rows: [{ row: 187adsyvkdvi0jwrdltkup6qn }, { row: 7637lufocd9wrnhj2u10mn1px }] }] }
  - { id: cuoeoubu8ybhssar53web1gh2, cells: [{ property: avjk16b3imom0lhim6oe0tv8h, text: "Joris" }, { property: 18dclq6ggeuomrkpyflj5djf6, checked: true }, { property: cbudvisc0jdvyu68r49k5piln, options: [{ option: 76lmycnh8ik2jny339g13jpf0 }, { option: 3b9cy5gfva6swlsu2sjvbftwr }] }, { property: 68u18qioyloaa7zmbr77iniqz, rows: [{ row: 87ofe4wgwrizv3bswbh32jtlx }] }] }
  - { id: a3awyq0zc0lbsr7n97cjljqf9, cells: [{ property: avjk16b3imom0lhim6oe0tv8h, text: "Pim" }, { property: cbudvisc0jdvyu68r49k5piln, options: [{ option: a4cefr65qq93fk99x33n6k2zc }] }, { property: 68u18qioyloaa7zmbr77iniqz, rows: [{ row: 3qtbze86u70owha99zv4uwx4d }] }] }
  - { id: eunmfs1unbggttbr7pk7i1lzn, cells: [{ property: avjk16b3imom0lhim6oe0tv8h, text: "Elif" }, { property: 18dclq6ggeuomrkpyflj5djf6, checked: true }, { property: cbudvisc0jdvyu68r49k5piln, options: [{ option: c6296tgw9h8soyd5poma3kpkj }, { option: a4cefr65qq93fk99x33n6k2zc }] }, { property: 68u18qioyloaa7zmbr77iniqz, rows: [{ row: d7g29n4q8mq1p3vwowsgu7s2l }, { row: 89qlxqwlfzl05tfbaa1b23zl5 }] }] }
  - { id: 4p2f9e7rmhjwjzf4c8tulctx0, cells: [{ property: avjk16b3imom0lhim6oe0tv8h, text: "Ada" }, { property: cbudvisc0jdvyu68r49k5piln, options: [{ option: c6296tgw9h8soyd5poma3kpkj }] }] }
