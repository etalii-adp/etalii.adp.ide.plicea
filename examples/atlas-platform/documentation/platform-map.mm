{
  "root": {
    "id": "86n0xu3qr6wv",
    "text": "Atlas Platform",
    "note": "How the grid data platform hangs together: where the data comes in, what it means, and who uses it.",
    "children": [
      {
        "id": "8fgrz6u3q6",
        "text": "Ingestion",
        "link": "0bi8o9am0axw43r5kmxiutm9x",
        "children": [
          {
            "id": "7l2woyrch043",
            "text": "Smart meter readings",
            "note": "Every 15 minutes, from 1.2 million meters, over SFTP and Kafka."
          },
          {
            "id": "vj2j5pps3myz",
            "text": "SCADA telemetry",
            "note": "Switch states and feeder loads, as events."
          },
          {
            "id": "lmgedwinx6",
            "text": "Weather feed"
          },
          {
            "id": "q3793kapmgp0",
            "text": "CRM export",
            "note": "Nightly; who owns it is still open."
          },
          {
            "id": "iu0snwkup2",
            "text": "Meter readings to Bronze",
            "link": "31a3mmswt1b8g3f3xq2736j8m"
          },
          {
            "id": "telemetry",
            "text": "Telemetry stream",
            "link": "6pzygmc8l4p1okqksobh5ev2p"
          }
        ]
      },
      {
        "id": "ebl09ykoc663",
        "text": "Ontology",
        "link": "3hrboxpt181yl7wr39nh9hhbv",
        "children": [
          {
            "id": "1t1wapy5sbv0",
            "text": "Asset model",
            "note": "Substation, feeder, transformer, meter, service point.",
            "link": "034sidy1chuwiynomxpe6uh8o"
          },
          {
            "id": "e23k9cnu830x",
            "text": "Customer model",
            "link": "3r1uqv6daflva816uf0vl3cte"
          },
          {
            "id": "topology",
            "text": "Grid topology",
            "link": "08moklr1aja7mhonh23n7s0z4"
          },
          {
            "id": "graph",
            "text": "Grid knowledge graph",
            "link": "95dnnc07g9nbg9gw5ekbrn7l9"
          }
        ]
      },
      {
        "id": "kxdp7fy3wavn",
        "text": "AI",
        "link": "3ub885byhvaq2oygn1ymss8u9",
        "children": [
          {
            "id": "triage",
            "text": "Outage triage agent",
            "link": "6hul541fqudj0ng550ye96zxz"
          },
          {
            "id": "forecast",
            "text": "Load forecast",
            "note": "Feeder load a day ahead, retrained weekly.",
            "link": "8knao1ntkrsyy347xixek3eui"
          },
          {
            "id": "anomaly",
            "text": "Anomaly detection",
            "link": "2j5vuegflmvgluu91c8th5raz"
          }
        ]
      },
      {
        "id": "r75g37eg1mu8",
        "text": "Data analysis",
        "link": "4fcm7pf3rbnvts4fh6w9nwk5h",
        "children": [
          {
            "id": "svqwakuo03jc",
            "text": "Loaded transformers map",
            "link": "7k04nmcoocd3e5pgj51iexeto"
          },
          {
            "id": "93qra0ft9i8m",
            "text": "Peak load queries",
            "link": "3j2qk63l2ef8nphzwf7hb4dsi"
          }
        ]
      },
      {
        "id": "7je9vjq678",
        "text": "Portal",
        "link": "eh1p7tna4nevp2wabvv51d853",
        "children": [
          {
            "id": "map",
            "text": "Live outage map"
          },
          {
            "id": "hkuvhu77g47h",
            "text": "Usage summary for customers"
          }
        ]
      },
      {
        "id": "hvcq0vjrevpe",
        "text": "Open questions",
        "children": [
          {
            "id": "fm8xlsft2uo4",
            "text": "Who owns the CRM export?"
          },
          {
            "id": "gq6w3i3j8wqd",
            "text": "Do we keep raw telemetry longer than 90 days?"
          },
          {
            "id": "em5ft64i68to",
            "text": "Which feeders go first in the 2027 reinforcement?"
          }
        ]
      }
    ]
  }
}
