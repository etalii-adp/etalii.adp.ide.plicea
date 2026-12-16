{
  "root": {
    "id": "bxsjx56o2z92lrpg7xmo9uyeo",
    "text": "Atlas Platform",
    "note": "How the grid data platform hangs together: where the data comes in, what it means, and who uses it.",
    "children": [
      {
        "id": "22q7wnwjmbm9m16iwy1i8lxrs",
        "text": "Ingestion",
        "link": "0bi8o9am0axw43r5kmxiutm9x",
        "children": [
          {
            "id": "73blk25zpuckneatjc6hu9fh8",
            "text": "Smart meter readings",
            "note": "Every 15 minutes, from 1.2 million meters, over SFTP and Kafka."
          },
          {
            "id": "dn85qq66wlimygtt32zf6sl7b",
            "text": "SCADA telemetry",
            "note": "Switch states and feeder loads, as events."
          },
          {
            "id": "0f4cr8zavnqw3l1ajpzbi4nse",
            "text": "Weather feed"
          },
          {
            "id": "1swr9isoumki1m8dpmnazgsv6",
            "text": "CRM export",
            "note": "Nightly; who owns it is still open."
          },
          {
            "id": "8o1u7cwfdtr2o5j6ds4naas7p",
            "text": "Meter readings to Bronze",
            "link": "31a3mmswt1b8g3f3xq2736j8m"
          },
          {
            "id": "exrzp5k26ssteq6cw8bpzsaq3",
            "text": "Telemetry stream",
            "link": "6pzygmc8l4p1okqksobh5ev2p"
          }
        ]
      },
      {
        "id": "8swfo639nftherpupbgnz595a",
        "text": "Ontology",
        "link": "3hrboxpt181yl7wr39nh9hhbv",
        "children": [
          {
            "id": "5zkxdesv1ksgqu6smyl1hvkqo",
            "text": "Asset model",
            "note": "Substation, feeder, transformer, meter, service point.",
            "link": "034sidy1chuwiynomxpe6uh8o"
          },
          {
            "id": "6at5twg2i406ltfml4wv8u1vp",
            "text": "Customer model",
            "link": "3r1uqv6daflva816uf0vl3cte"
          },
          {
            "id": "a9fv67oo49t4ku9gq9elp1kyh",
            "text": "Grid topology",
            "link": "08moklr1aja7mhonh23n7s0z4"
          },
          {
            "id": "92pdq4p3k2hoad87cdgwsh4wb",
            "text": "Grid knowledge graph",
            "link": "95dnnc07g9nbg9gw5ekbrn7l9"
          }
        ]
      },
      {
        "id": "39yk58kzh69p4fr4507gcucvz",
        "text": "AI",
        "link": "3ub885byhvaq2oygn1ymss8u9",
        "children": [
          {
            "id": "a9nt8fd7gzvop0jga6vggq8np",
            "text": "Outage triage agent",
            "link": "6hul541fqudj0ng550ye96zxz"
          },
          {
            "id": "alu89uaijmmn0izkd03n1wmp8",
            "text": "Load forecast",
            "note": "Feeder load a day ahead, retrained weekly.",
            "link": "8knao1ntkrsyy347xixek3eui"
          },
          {
            "id": "b3wp4re9jhuprd6a97l0turkl",
            "text": "Anomaly detection",
            "link": "2j5vuegflmvgluu91c8th5raz"
          }
        ]
      },
      {
        "id": "9ffycz01ndhmf4jbh51b2t77r",
        "text": "Data analysis",
        "link": "4fcm7pf3rbnvts4fh6w9nwk5h",
        "children": [
          {
            "id": "2m5jaqtxgp55qvnnq69d4gdco",
            "text": "Loaded transformers map",
            "link": "7k04nmcoocd3e5pgj51iexeto"
          },
          {
            "id": "262zzflmt9n9vhpkg1cpq8qjp",
            "text": "Peak load queries",
            "link": "3j2qk63l2ef8nphzwf7hb4dsi"
          }
        ]
      },
      {
        "id": "2lrx1sx6g53szw85fovw2vzag",
        "text": "Portal",
        "link": "eh1p7tna4nevp2wabvv51d853",
        "children": [
          {
            "id": "9wmlcuf7nh21mtsuyhtoryjsx",
            "text": "Live outage map"
          },
          {
            "id": "0lquoz28l5jwpa8lmvbbpzzo6",
            "text": "Usage summary for customers"
          }
        ]
      },
      {
        "id": "diyh0f4c8n5vskeo74newo49m",
        "text": "Open questions",
        "children": [
          {
            "id": "bvldjdfr7tqlb7bg4fpr0hv25",
            "text": "Who owns the CRM export?"
          },
          {
            "id": "f3mhmszh5uzlppmc472rlutap",
            "text": "Do we keep raw telemetry longer than 90 days?"
          },
          {
            "id": "89oxg1b8rw5undg5tv6x6dtwu",
            "text": "Which feeders go first in the 2027 reinforcement?"
          }
        ]
      }
    ]
  }
}
