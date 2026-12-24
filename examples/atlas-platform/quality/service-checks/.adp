# Shared settings of this folder. Committed with the project.
id: ea47il95xjshevecioel0ye5t
name: "Service checks"
kind: adp/structure-group@0.0.1
accepts: [adp/network-client-rest, adp/network-client-websockets, adp/network-client-grpc, adp/network-client-tcp, adp/network-client-udp, adp/structure-group]
children:
  - { id: ec3t8qwi44nmbx9chvklji5nh, file: energy-data-services.adp }
  - { id: 276lrk4lvaurxxkyastr92m94, file: meter-event-feed.adp }
  - { id: 8ugfzs1kpfh4nh03jhqig3klf, file: forecast-service-calls.adp }
  - { id: bhlozpcgvynfc1zkqd7z9bcti, file: line-protocol-checks.adp }
  - { id: 1b8uyiolqb9saqvog5k9dfe10, file: clock-and-name-lookups.adp }
