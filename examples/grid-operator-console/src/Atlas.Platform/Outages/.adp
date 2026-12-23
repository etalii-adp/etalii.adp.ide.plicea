# Shared settings of this folder. Committed with the project.
id: bm0os12fjmt4v21ccia2d50nf
name: "Outages"
kind: adp/structure-group@0.0.1
accepts: [adp/source-csharp, adp/structure-group]
children:
  - { id: bczyjxdzcwql8q7e8rp1gdqqn, file: HttpOutageSource.cs, name: "HttpOutageSource", kind: adp/source-csharp@0.0.1 }
  - { id: 38m3du35co038yynxj0urevif, file: IOutageSource.cs, name: "IOutageSource", kind: adp/source-csharp@0.0.1 }
  - { id: c8db3iom7dn1z98qp3dwn5j7t, file: Outage.cs, name: "Outage", kind: adp/source-csharp@0.0.1 }
  - { id: bwzp9w8fthh35rykawftjnnkr, file: OutageCause.cs, name: "OutageCause", kind: adp/source-csharp@0.0.1 }
  - { id: 32j2zhgjm2tcjivwdkq11xmxu, file: SampleOutageSource.cs, name: "SampleOutageSource", kind: adp/source-csharp@0.0.1 }
