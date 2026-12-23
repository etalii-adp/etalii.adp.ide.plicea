# Shared settings of this folder. Committed with the project.
id: 944nqc7ysfmril6b81biayj4p
name: "Tests"
kind: adp/structure-group@0.0.1
accepts: [adp/source-python, adp/structure-group]
children:
  - { id: 2zecoljszkxkalentgqqf4xyl, file: test_collector.py, name: "Collector tests", kind: adp/source-python@0.0.1 }
  - { id: 3qof012qhe0k1xdigkkcw46w9, file: test_head_end.py, name: "Head-end client tests", kind: adp/source-python@0.0.1 }
  - { id: cdoio721niqgh2ufupfwdm9uf, file: test_validation.py, name: "Validation tests", kind: adp/source-python@0.0.1 }
  - { id: 9zfod717m6kz0ir75pvqtp22a, file: test_gaps.py, name: "Gap tests", kind: adp/source-python@0.0.1 }
  - { id: ex19yix7brpxnktf4zppdrzgp, file: test_store.py, name: "Store tests", kind: adp/source-python@0.0.1 }
  - { id: 92zl319uj8m84l0t5fohmnqhk, file: test_landing_zone.py, name: "Landing zone tests", kind: adp/source-python@0.0.1 }
  - { id: 0symf7788fx926vb46dfg840o, file: test_simulator.py, name: "Simulator tests", kind: adp/source-python@0.0.1 }
  - { id: 0qg30syrn21tgvrnoaeenlmr6, file: test_cli.py, name: "Command line tests", kind: adp/source-python@0.0.1 }
  - { id: abyo9s2z4kfbmyqmpj1iyo6uu, file: conftest.py, name: "Shared fixtures", kind: adp/source-python@0.0.1 }
  - { id: 4dtsj2lhiaze4x5zrlch5cw2i, file: __init__.py, name: "Package", kind: adp/source-python@0.0.1 }
canvas:
  - { place: 2zecoljszkxkalentgqqf4xyl, x: 0, y: 0 }
  - { place: 3qof012qhe0k1xdigkkcw46w9, x: 255, y: 0 }
  - { place: cdoio721niqgh2ufupfwdm9uf, x: 510, y: 0 }
  - { place: 9zfod717m6kz0ir75pvqtp22a, x: 765, y: 0 }
  - { place: ex19yix7brpxnktf4zppdrzgp, x: 0, y: 190 }
  - { place: 92zl319uj8m84l0t5fohmnqhk, x: 255, y: 190 }
  - { place: 0symf7788fx926vb46dfg840o, x: 510, y: 190 }
  - { place: 0qg30syrn21tgvrnoaeenlmr6, x: 765, y: 190 }
  - { place: abyo9s2z4kfbmyqmpj1iyo6uu, x: 0, y: 380 }
  - { place: 4dtsj2lhiaze4x5zrlch5cw2i, x: 255, y: 380 }
