# Shared settings of this folder. Committed with the project.
id: 47yj9lz9cmqs9vl6skwis9gua
name: "Ferry.Service"
kind: adp/code-dotnet-project@0.0.1
accepts: [adp/source-csharp, adp/source-json, adp/code-dotnet-project-structure]
tools: [adp/code-dotnet-dependencies]
children:
  - { id: 57zp2bytppnxdpxpu1bcnv1qm, file: Composition.cs, name: "Composition", kind: adp/source-csharp@0.0.1 }
  - { id: 5dr4b3ivhbzmjxo2gx5mmiejk, file: FerryRest.cs, name: "FerryRest", kind: adp/source-csharp@0.0.1 }
  - { id: ag7k1k5r3vubrn6yy6cyu0pea, file: MorningRound.cs, name: "MorningRound", kind: adp/source-csharp@0.0.1 }
  - { id: 4cbnkkacfq4sm0d68al6uh11c, file: Program.cs, name: "Program", kind: adp/source-csharp@0.0.1 }
  - { id: 3y3yeyg75kkp8y6mwag4kh1uh, file: TicketRequest.cs, name: "TicketRequest", kind: adp/source-csharp@0.0.1 }
  - { id: afeh1ipbyfzfdcp7zp12nz262, file: appsettings.GullIsland.json, name: "appsettings.GullIsland.json", kind: adp/source-json@0.0.1 }
  - { id: 845ezyo20de0qcm3t4zqsum6o, file: appsettings.NorthHarbour.json, name: "appsettings.NorthHarbour.json", kind: adp/source-json@0.0.1 }
  - { id: cx9tjugngnzqtmycdj6l5vruh, file: appsettings.json, name: "appsettings.json", kind: adp/source-json@0.0.1 }
