# Shared settings of this folder. Committed with the project.
id: 1fc10ctuca3klcmgosk5n5q1q
name: "Collector"
kind: adp/structure-group@0.0.1
accepts: [adp/source-python, adp/structure-group]
children:
  - { id: 9boz7jfymikdfmdmsgz1b4k61, folder: simulator }
  - { id: e7h0b331luq2to7ot2fr08e8i, file: __main__.py, name: "Entry point", kind: adp/source-python@0.0.1 }
  - { id: c8h586mhsyv6y9u6glj4l62x2, file: cli.py, name: "Commands", kind: adp/source-python@0.0.1 }
  - { id: acwgpn74jz4lphap7w2ishah1, file: settings.py, name: "Settings", kind: adp/source-python@0.0.1 }
  - { id: 9dbxmlhnlvxx9wc5xrrll5jd1, file: collector.py, name: "Collector run", kind: adp/source-python@0.0.1 }
  - { id: aq4n99dzw4yca1jow2raeofsl, file: head_end.py, name: "Head-end client", kind: adp/source-python@0.0.1 }
  - { id: 2yxxe937kgbuxylzo6hzq1msb, file: validation.py, name: "Reading validation", kind: adp/source-python@0.0.1 }
  - { id: 7tvfjgrbqy2hjudtxtyz59u8f, file: gaps.py, name: "Gaps and estimates", kind: adp/source-python@0.0.1 }
  - { id: c73k2wq77tprjhjfk1gug87zh, file: store.py, name: "Store", kind: adp/source-python@0.0.1 }
  - { id: 3kuynks9jsluk3pkisxjgozog, file: landing_zone.py, name: "Landing zone", kind: adp/source-python@0.0.1 }
  - { id: epq0ekghmqarqkp52obt56fkv, file: readings.py, name: "Readings", kind: adp/source-python@0.0.1 }
  - { id: 2v9v8lejasw62pag607jefbpq, file: report.py, name: "Report", kind: adp/source-python@0.0.1 }
  - { id: ah0cf6zo3tr2b2becwa3wkulr, file: __init__.py, name: "Package", kind: adp/source-python@0.0.1 }
canvas:
  - { place: 9boz7jfymikdfmdmsgz1b4k61, x: 765, y: 190 }
  - { place: e7h0b331luq2to7ot2fr08e8i, x: 0, y: 0 }
  - { place: c8h586mhsyv6y9u6glj4l62x2, x: 255, y: 0 }
  - { place: acwgpn74jz4lphap7w2ishah1, x: 510, y: 0 }
  - { place: 9dbxmlhnlvxx9wc5xrrll5jd1, x: 0, y: 190 }
  - { place: aq4n99dzw4yca1jow2raeofsl, x: 0, y: 380 }
  - { place: 2yxxe937kgbuxylzo6hzq1msb, x: 255, y: 380 }
  - { place: 7tvfjgrbqy2hjudtxtyz59u8f, x: 510, y: 380 }
  - { place: c73k2wq77tprjhjfk1gug87zh, x: 765, y: 380 }
  - { place: 3kuynks9jsluk3pkisxjgozog, x: 0, y: 570 }
  - { place: epq0ekghmqarqkp52obt56fkv, x: 255, y: 570 }
  - { place: 2v9v8lejasw62pag607jefbpq, x: 765, y: 0 }
  - { place: ah0cf6zo3tr2b2becwa3wkulr, x: 510, y: 570 }
  - { from: e7h0b331luq2to7ot2fr08e8i, to: c8h586mhsyv6y9u6glj4l62x2 }
  - { from: c8h586mhsyv6y9u6glj4l62x2, to: 9dbxmlhnlvxx9wc5xrrll5jd1 }
  - { from: c8h586mhsyv6y9u6glj4l62x2, to: acwgpn74jz4lphap7w2ishah1 }
  - { from: c8h586mhsyv6y9u6glj4l62x2, to: 2v9v8lejasw62pag607jefbpq }
  - { from: c8h586mhsyv6y9u6glj4l62x2, to: 9boz7jfymikdfmdmsgz1b4k61 }
  - { from: 9dbxmlhnlvxx9wc5xrrll5jd1, to: aq4n99dzw4yca1jow2raeofsl }
  - { from: 9dbxmlhnlvxx9wc5xrrll5jd1, to: 2yxxe937kgbuxylzo6hzq1msb }
  - { from: 9dbxmlhnlvxx9wc5xrrll5jd1, to: 7tvfjgrbqy2hjudtxtyz59u8f }
  - { from: 9dbxmlhnlvxx9wc5xrrll5jd1, to: c73k2wq77tprjhjfk1gug87zh }
  - { from: 9dbxmlhnlvxx9wc5xrrll5jd1, to: 3kuynks9jsluk3pkisxjgozog }
