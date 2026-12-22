# Shared settings of this folder. Committed with the project.
id: 254ll6xynbjob57rdy600pnw4
name: "Atlas Platform"
kind: adp/structure-solution@0.0.1
accepts: [adp/structure-group, adp/github-spec-kit]
children:
  - { id: 0bi8o9am0axw43r5kmxiutm9x, folder: ingestion }
  - { id: 0mccl2f35hnt9u0ajmxz0d6ge, folder: schemas }
  - { id: 3hrboxpt181yl7wr39nh9hhbv, folder: ontology }
  - { id: 3ub885byhvaq2oygn1ymss8u9, folder: ai }
  - { id: 4fcm7pf3rbnvts4fh6w9nwk5h, folder: data-analysis }
  - { id: eh1p7tna4nevp2wabvv51d853, folder: portal }
  - { id: 7j45j3gs9zkakps1c0mttrkbg, folder: applications }
  - { id: bi12ou090iszeiuv2dy45neu1, folder: components }
  - { id: 9j9ec87b8m5qmi6nprw8efqt0, folder: delivery }
  - { id: envzv3i4b3y1bt0qlpkc0s503, folder: quality }
  - { id: 412udvm22k0yc8b4i2md7ny14, folder: documentation }
  - { id: cbn8os2q27jrchg9ialjot1gl, folder: arts }
  - { id: btkyl9io84v0nyglyz9nhn5k0, folder: chemistry }
  - { id: navkmi6t1412xxuhamac6oneq, folder: requirements }
  - { id: aszro0d1ceyrdu887b27er6u5, folder: science }
  - { id: dnklxrmiaghek8jblv3wl5teb, folder: code }
  - { id: d20wftd2bwk4akiko70vgme8y, folder: nodejs }
  - { id: b8my2aljerw5ijq9ad5u1y0as, folder: rust }
  - { id: t93cstytzkddalzj14d6nliu0, file: spec-kit.speckit.yaml, name: "Feature specs", kind: adp/github-spec-kit@0.0.1 }
canvas:
  - { place: 0bi8o9am0axw43r5kmxiutm9x, x: 0, y: 95 }
  - { place: 0mccl2f35hnt9u0ajmxz0d6ge, x: 0, y: -75 }
  - { place: 3hrboxpt181yl7wr39nh9hhbv, x: 255, y: 20 }
  - { place: 3ub885byhvaq2oygn1ymss8u9, x: 510, y: -75 }
  - { place: 4fcm7pf3rbnvts4fh6w9nwk5h, x: 510, y: 110 }
  - { place: eh1p7tna4nevp2wabvv51d853, x: 765, y: 110 }
  - { place: 7j45j3gs9zkakps1c0mttrkbg, x: 510, y: 300 }
  - { place: bi12ou090iszeiuv2dy45neu1, x: 765, y: 300 }
  - { place: 9j9ec87b8m5qmi6nprw8efqt0, x: 255, y: 275 }
  - { place: envzv3i4b3y1bt0qlpkc0s503, x: 0, y: 275 }
  - { place: 412udvm22k0yc8b4i2md7ny14, x: 765, y: -75 }
  - { place: cbn8os2q27jrchg9ialjot1gl, x: 1020, y: -75 }
  - { place: btkyl9io84v0nyglyz9nhn5k0, x: 1020, y: 110 }
  - { place: navkmi6t1412xxuhamac6oneq, x: 1020, y: 300 }
  - { place: aszro0d1ceyrdu887b27er6u5, x: 1275, y: 300 }
  - { place: dnklxrmiaghek8jblv3wl5teb, x: 1275, y: 110 }
  - { place: d20wftd2bwk4akiko70vgme8y, x: 1530, y: 110 }
  - { place: b8my2aljerw5ijq9ad5u1y0as, x: 1530, y: 300 }
  - { from: 0mccl2f35hnt9u0ajmxz0d6ge, to: 0bi8o9am0axw43r5kmxiutm9x }
  - { from: 0bi8o9am0axw43r5kmxiutm9x, to: 3hrboxpt181yl7wr39nh9hhbv }
  - { from: 3hrboxpt181yl7wr39nh9hhbv, to: 3ub885byhvaq2oygn1ymss8u9 }
  - { from: 3hrboxpt181yl7wr39nh9hhbv, to: 4fcm7pf3rbnvts4fh6w9nwk5h }
  - { from: 3ub885byhvaq2oygn1ymss8u9, to: 4fcm7pf3rbnvts4fh6w9nwk5h }
  - { from: 4fcm7pf3rbnvts4fh6w9nwk5h, to: eh1p7tna4nevp2wabvv51d853 }
  - { from: 4fcm7pf3rbnvts4fh6w9nwk5h, to: 7j45j3gs9zkakps1c0mttrkbg }
  - { from: bi12ou090iszeiuv2dy45neu1, to: eh1p7tna4nevp2wabvv51d853 }
  - { from: envzv3i4b3y1bt0qlpkc0s503, to: 9j9ec87b8m5qmi6nprw8efqt0 }
  - { note: avcswehsn2bgoo24susglgc48, by: "Priya Nair", at: "2026-11-30T16:05:00.000Z", colour: yellow, box: { x: 1275, y: -75, width: 250, height: 165 }, text: "**Before the 0.9 release**\n- [x] Outage map page\n- [ ] Tariff classes in the ontology\n- [ ] Backtest of the load forecast\n  - *2025 data is still missing*" }
