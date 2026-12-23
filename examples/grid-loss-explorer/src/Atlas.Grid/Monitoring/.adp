# Shared settings of this folder. Committed with the project.
id: co7f9jng83ucdxyuvoo6i28ng
name: "Monitoring"
kind: adp/structure-group@0.0.1
accepts: [adp/source-csharp, adp/structure-group]
children:
  - { id: 99dbdfurvtmixk33pwxfqzpzk, file: Alert.cs, name: "Alert", kind: adp/source-csharp@0.0.1 }
  - { id: d0owwad91949bwyrbeupqwh2g, file: AlertRule.cs, name: "AlertRule", kind: adp/source-csharp@0.0.1 }
  - { id: 0pkqowz5zj69yzlb4mzoswzzh, file: AlertSeverity.cs, name: "AlertSeverity", kind: adp/source-csharp@0.0.1 }
  - { id: 6e16m228lg6m6f3ssm8vy55yi, file: FeederMonitor.cs, name: "FeederMonitor", kind: adp/source-csharp@0.0.1 }
  - { id: a7wve9ekgj3wsdab8qyomg9ie, file: IAlertSink.cs, name: "IAlertSink", kind: adp/source-csharp@0.0.1 }
  - { id: 4xj3gjj286ezcoqkdcn0osfsz, file: OverloadRule.cs, name: "OverloadRule", kind: adp/source-csharp@0.0.1 }
  - { id: 5nt5jh37r5jtxkmjjzewfw33q, file: VoltageDropRule.cs, name: "VoltageDropRule", kind: adp/source-csharp@0.0.1 }
