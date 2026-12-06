# Shared settings of this folder. Committed with the project.
id: 1h44j3gisyodh5ynivvchtoyi
name: "Reading collector"
kind: adp/application-project-python@0.0.1
accepts: [adp/source-python, adp/structure-group]
children:
  - { id: 1fc10ctuca3klcmgosk5n5q1q, folder: reading_collector }
  - { id: 944nqc7ysfmril6b81biayj4p, folder: tests }
  - { id: 67q6ls5vlknacwb6bhr689irq, file: pyproject.toml, name: "pyproject.toml", kind: adp/structure-file@0.0.1 }
  - { id: c1hspgf81pau91snv1os2tz39, file: uv.lock, name: "uv.lock", kind: adp/structure-file@0.0.1 }
  - { id: 0tg2n9r7sri25hvctksrvhkru, file: ".python-version", name: ".python-version", kind: adp/structure-file@0.0.1 }
canvas:
  - { from: 944nqc7ysfmril6b81biayj4p, to: 1fc10ctuca3klcmgosk5n5q1q }
