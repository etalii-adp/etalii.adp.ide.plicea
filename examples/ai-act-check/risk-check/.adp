# Shared settings of this folder. Committed with the project.
id: 79u8i4ncd2th8bfe83bqo5umc
name: "Risk check"
kind: adp/code-python-project@0.0.1
accepts: [adp/source-python]
tools: [adp/code-python-tests]
children:
  - { id: e54l86griiatjthcz4me9e43h, file: risk_check.py, name: "risk_check", kind: adp/source-python@0.0.1 }
  - { id: 0ttl2zoqlttjoma1zlqq9kaap, file: test_risk_check.py, name: "test_risk_check", kind: adp/source-python@0.0.1 }
