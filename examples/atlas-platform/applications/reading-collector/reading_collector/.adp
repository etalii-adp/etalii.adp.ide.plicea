# Shared settings of this folder. Committed with the project.
id: 1fc10ctuca3klcmgosk5n5q1q
name: "Collector"
kind: adp/structure-group@0.0.1
accepts: [adp/source-python, adp/structure-group]
children:
  - { id: e7h0b331luq2to7ot2fr08e8i, file: __main__.py, name: "Entry point", kind: adp/source-python@0.0.1 }
  - { id: acwgpn74jz4lphap7w2ishah1, file: settings.py, name: "Settings", kind: adp/source-python@0.0.1 }
  - { id: aq4n99dzw4yca1jow2raeofsl, file: head_end.py, name: "Head-end client", kind: adp/source-python@0.0.1 }
  - { id: 2yxxe937kgbuxylzo6hzq1msb, file: validation.py, name: "Reading validation", kind: adp/source-python@0.0.1 }
  - { id: 3kuynks9jsluk3pkisxjgozog, file: landing_zone.py, name: "Landing zone", kind: adp/source-python@0.0.1 }
  - { id: ah0cf6zo3tr2b2becwa3wkulr, file: __init__.py, name: "__init__.py", kind: adp/structure-file@0.0.1 }
