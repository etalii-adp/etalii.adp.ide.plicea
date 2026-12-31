# Shared settings of this folder. Committed with the project.
id: ag0a4mtj2umd4purnck58cpgt
name: "RepairCafe.Bookings"
kind: adp/code-dotnet-project@0.0.1
accepts: [adp/source-csharp, adp/source-json, adp/code-dotnet-project-structure]
tools: [adp/code-dotnet-dependencies]
children:
  - { id: az9jfwzpp6g7co44hquxm9men, file: Bookings.cs, name: "Bookings", kind: adp/source-csharp@0.0.1 }
  - { id: cj31f16glh6pryslumojyuxxl, file: Messages.cs, name: "Messages", kind: adp/source-csharp@0.0.1 }
  - { id: 36wmmlhrcrl5kxnfqkmblgxl7, file: Program.cs, name: "Program", kind: adp/source-csharp@0.0.1 }
  - { id: 4wtivnn29ryd3wbvmbqivch71, file: Rules.cs, name: "Rules", kind: adp/source-csharp@0.0.1 }
  - { id: 5746kacdit4jlqst5uggnjocs, file: Storage.cs, name: "Storage", kind: adp/source-csharp@0.0.1 }
