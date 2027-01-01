# Shared settings of this folder. Committed with the project.
id: 5ngaoaqw3c7143xfahkd1s7hf
name: "Platform services"
kind: adp/structure-group@0.0.1
accepts: [adp/platform-service, adp/platform-data-store, adp/platform-channel, adp/structure-group]
children:
  - { id: e3tki3qg8g8bpn6n0lar7dbvu, file: meter-events.channel.yaml, name: "Meter events", kind: adp/platform-channel@0.0.1 }
  - { id: a70hxyx0dah8j523r4hsr2b9n, file: silver-lake.store.yaml, name: "Silver lake", kind: adp/platform-data-store@0.0.1 }
  - { id: enmngb7n85jkapes5q4u3dtkz, file: key-vault.service.yaml, name: "Key vault", kind: adp/platform-service@0.0.1 }
