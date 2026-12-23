# Shared settings of this folder. Committed with the project.
id: 03hbhgeh94jfdhfqtdrex0e3t
name: "Metering"
kind: adp/structure-group@0.0.1
accepts: [adp/source-csharp, adp/structure-group]
children:
  - { id: 3wqjlq9g231w8frtz2osh3c7u, file: HouseholdUsage.cs, name: "HouseholdUsage", kind: adp/source-csharp@0.0.1 }
  - { id: 7knhrdzbf9dgiluwt0xylez0m, file: HttpUsageSource.cs, name: "HttpUsageSource", kind: adp/source-csharp@0.0.1 }
  - { id: 49biknbc3yunv3nqc7089r0z6, file: IUsageSource.cs, name: "IUsageSource", kind: adp/source-csharp@0.0.1 }
  - { id: 7zc2fuxu5bx7gu6gma43l38cp, file: SampleUsageSource.cs, name: "SampleUsageSource", kind: adp/source-csharp@0.0.1 }
