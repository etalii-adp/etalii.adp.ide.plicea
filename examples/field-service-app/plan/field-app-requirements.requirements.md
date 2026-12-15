{
  "requirements": [
    {
      "id": "GOAL-1",
      "title": "Every visit is closed the first time, with proof that it was done",
      "text": "The one sentence everything below has to serve.",
      "state": "Approved",
      "children": [
        {
          "id": "REQ-1",
          "title": "A technician works the whole day without a signal",
          "state": "Implemented",
          "priority": "Must",
          "link": "7u49mh3g5vjt2q83qxkhbsimd",
          "children": [
            {
              "id": "REQ-1.1",
              "title": "The planning day opens in full with no connection",
              "state": "Verified",
              "priority": "Must"
            },
            {
              "id": "REQ-1.2",
              "title": "A closed visit waits on the device through any number of restarts",
              "state": "Implemented",
              "priority": "Must",
              "link": "h6r8j5fg162olifsw4zede0yd"
            },
            {
              "id": "REQ-1.3",
              "title": "The planning says how many visits wait to be sent",
              "state": "Implemented",
              "priority": "Should"
            }
          ]
        },
        {
          "id": "REQ-2",
          "title": "A visit is closed only with what proves it was done",
          "state": "Approved",
          "priority": "Must",
          "link": "pvz62al43m1zt8po04zkm2xtf",
          "children": [
            {
              "id": "REQ-2.1",
              "title": "A meter exchange asks for a photo before and after the work",
              "state": "Approved",
              "priority": "Must"
            },
            {
              "id": "REQ-2.2",
              "title": "Photos are sent after every visit that waits",
              "state": "Approved",
              "priority": "Should"
            },
            {
              "id": "REQ-2.3",
              "title": "A meter is read by its camera, without typing the number",
              "state": "Draft",
              "priority": "Could",
              "link": "8mhqf0u9rq47b58qysyb133x7"
            }
          ]
        },
        {
          "id": "REQ-3",
          "title": "Every step takes one hand, with gloves on",
          "state": "Approved",
          "priority": "Must",
          "link": "o2hha3xqlpbgje0pukronkd32",
          "children": [
            {
              "id": "REQ-3.1",
              "title": "Buttons are at least 12 mm high",
              "state": "Implemented",
              "priority": "Must",
              "link": "9jmtqc0omynzj3g22z85osxsl"
            },
            {
              "id": "REQ-3.2",
              "title": "Every screen reads in daylight and in a dark cellar",
              "state": "Draft",
              "priority": "Should"
            }
          ]
        },
        {
          "id": "REQ-4",
          "title": "The planners own the order of the day",
          "state": "Approved",
          "priority": "Must",
          "link": "2n0nwje9y5ob4on3zsrskbsxh",
          "children": [
            {
              "id": "REQ-4.1",
              "title": "A technician who changes the order says why",
              "state": "Draft",
              "priority": "Should"
            }
          ]
        }
      ]
    }
  ]
}
