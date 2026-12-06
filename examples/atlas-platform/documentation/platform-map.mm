{
  "root": {
    "text": "Atlas Platform",
    "note": "How the grid data platform hangs together: where the data comes in, what it means, and who uses it.",
    "children": [
      {
        "text": "Ingestion",
        "link": "0bi8o9am0axw43r5kmxiutm9x",
        "children": [
          {
            "text": "Smart meter readings",
            "note": "Every 15 minutes, from 1.2 million meters, over SFTP and Kafka."
          },
          {
            "text": "SCADA telemetry",
            "note": "Switch states and feeder loads, as events."
          },
          {
            "text": "Weather feed"
          },
          {
            "text": "CRM export",
            "note": "Nightly; who owns it is still open."
          },
          {
            "text": "Meter readings to Bronze",
            "link": "31a3mmswt1b8g3f3xq2736j8m"
          },
          {
            "text": "Telemetry stream",
            "link": "6pzygmc8l4p1okqksobh5ev2p"
          }
        ]
      },
      {
        "text": "Ontology",
        "link": "3hrboxpt181yl7wr39nh9hhbv",
        "children": [
          {
            "text": "Asset model",
            "note": "Substation, feeder, transformer, meter, service point.",
            "link": "034sidy1chuwiynomxpe6uh8o"
          },
          {
            "text": "Customer model",
            "link": "3r1uqv6daflva816uf0vl3cte"
          },
          {
            "text": "Grid topology",
            "link": "08moklr1aja7mhonh23n7s0z4"
          },
          {
            "text": "Grid knowledge graph",
            "link": "95dnnc07g9nbg9gw5ekbrn7l9"
          }
        ]
      },
      {
        "text": "AI",
        "link": "3ub885byhvaq2oygn1ymss8u9",
        "children": [
          {
            "text": "Outage triage agent",
            "link": "6hul541fqudj0ng550ye96zxz"
          },
          {
            "text": "Load forecast",
            "note": "Feeder load a day ahead, retrained weekly.",
            "link": "8knao1ntkrsyy347xixek3eui"
          },
          {
            "text": "Anomaly detection",
            "link": "2j5vuegflmvgluu91c8th5raz"
          }
        ]
      },
      {
        "text": "Data analysis",
        "link": "4fcm7pf3rbnvts4fh6w9nwk5h",
        "children": [
          {
            "text": "Loaded transformers map",
            "link": "7k04nmcoocd3e5pgj51iexeto"
          },
          {
            "text": "Peak load queries",
            "link": "3j2qk63l2ef8nphzwf7hb4dsi"
          }
        ]
      },
      {
        "text": "Portal",
        "link": "eh1p7tna4nevp2wabvv51d853",
        "children": [
          {
            "text": "Live outage map"
          },
          {
            "text": "Usage summary for customers"
          }
        ]
      },
      {
        "text": "Open questions",
        "children": [
          {
            "text": "Who owns the CRM export?"
          },
          {
            "text": "Do we keep raw telemetry longer than 90 days?"
          },
          {
            "text": "Which feeders go first in the 2027 reinforcement?"
          }
        ]
      }
    ]
  }
}
