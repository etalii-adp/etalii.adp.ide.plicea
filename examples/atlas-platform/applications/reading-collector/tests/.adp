# Shared settings of this folder. Committed with the project.
id: 944nqc7ysfmril6b81biayj4p
name: "Tests"
kind: adp/structure-group@0.0.1
accepts: [adp/source-python, adp/structure-group]
children:
  - { id: cdoio721niqgh2ufupfwdm9uf, file: test_validation.py, name: "Validation tests", kind: adp/source-python@0.0.1 }
  - { id: 92zl319uj8m84l0t5fohmnqhk, file: test_landing_zone.py, name: "Landing zone tests", kind: adp/source-python@0.0.1 }
  - { id: abyo9s2z4kfbmyqmpj1iyo6uu, file: conftest.py, name: "conftest.py", kind: adp/structure-file@0.0.1 }
