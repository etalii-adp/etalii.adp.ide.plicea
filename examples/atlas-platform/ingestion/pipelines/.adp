# Shared settings of this folder. Committed with the project.
id: 0iblxuegyh64humvcb8h9ras4
name: "Pipelines"
kind: adp/structure-group@0.0.1
accepts: [adp/data-pipeline, adp/structure-group]
children:
  - { id: 31a3mmswt1b8g3f3xq2736j8m, folder: meter-readings-to-bronze }
  - { id: 6pzygmc8l4p1okqksobh5ev2p, folder: telemetry-stream }
  - { id: 9oo6p3z4mq8lutc6syguyevdx, folder: weather-enrichment }
  - { id: 692j2wo8mzpyjxtlyrk5ptza4, folder: customer-sync }
