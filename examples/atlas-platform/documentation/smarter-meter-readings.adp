id: bxr2a38sxdrzp9h254orhoxq1
name: "Smarter meter readings"
kind: adp/knowledge-kanban-board@0.0.1
columns:
  - { id: 9b6j7brnsw2waj641guacsxth, name: Backlog, color: muted }
  - { id: 0cbn7oke62ntjvdxzp46zabd6, name: Ready, color: yellow }
  - { id: 0ok0gv4ycufg2duh5god7sv83, name: Doing, color: blue, limit: 3 }
  - { id: 0s1fbhqrdwx8rxtcx07wy0ta8, name: "In review", color: purple, limit: 2 }
  - { id: 9ae1gf0p8j5332n9br0b4jl7m, name: Done, color: green }
lanes:
  - { id: 3ap56m1lf6o619ry2mmy2tl1j, name: "Readings every 15 minutes", color: teal }
  - { id: 9a7glclu58b62lp1elha5cayy, name: "A price for every hour", color: orange }
items:
  - { id: 0es4ytoosl28t59m5tsbea4r1, title: "Agree on the format with the grid operator", column: 9ae1gf0p8j5332n9br0b4jl7m, lane: 3ap56m1lf6o619ry2mmy2tl1j, text: "The operator sends one file per district every quarter of an hour.\n\n- [x] Names and units of every field\n- [x] What a missing reading looks like\n- [x] Who to call at night", assignee: "Priya Nair", tags: [grid] }
  - { id: cmfiv6kq62efa88i0blc55p98, title: "Take in the readings as they arrive", column: 0ok0gv4ycufg2duh5god7sv83, lane: 3ap56m1lf6o619ry2mmy2tl1j, text: "Today a night job reads one large file. From now on every file is read **within a minute** of its arrival.\n\n1. Watch the folder of the operator\n2. Read and check one file at a time\n3. Put aside what is refused, with the reason\n\nA file that comes twice must not count twice.", assignee: "Jonas Weber", tags: [ingestion, performance], color: blue, link: 3h8k1v6p0d4n9s2x7c5b0m4q1 }
  - { id: 35cmvh1nosfolf5n8blj5a09b, title: "Refuse a reading that cannot be", column: 0s1fbhqrdwx8rxtcx07wy0ta8, lane: 3ap56m1lf6o619ry2mmy2tl1j, text: "A meter never runs backwards, and no home uses 40 kWh in a quarter of an hour.\n\n- [x] Lower than the one before\n- [x] More than the connection allows\n- [ ] From a meter that was taken away", assignee: "Mei Tanaka", tags: [quality, ingestion] }
  - { id: 6wgqkw70ghz6y6bh5a29vlea9, title: "Fill the gaps of a meter that was silent", column: 0cbn7oke62ntjvdxzp46zabd6, lane: 3ap56m1lf6o619ry2mmy2tl1j, text: "A gap of up to two hours is filled with what the home used at the same time the week before, and is **marked as an estimate** wherever it shows.", assignee: "Jonas Weber", tags: [quality] }
  - { id: 4zhadduyqmmsl2s6abvwd8ydl, title: "Keep the raw readings for two years only", column: 9b6j7brnsw2waj641guacsxth, lane: 3ap56m1lf6o619ry2mmy2tl1j, text: "> Readings of every quarter tell when somebody is at home.\n\nAfter two years only the total of a day is kept. The policy is in *Data quality policy*.", tags: [privacy], color: red }
  - { id: 5lrkribjkikdpfi984oew5eqc, title: "Show today and tomorrow in one chart", column: 0ok0gv4ycufg2duh5god7sv83, lane: 9a7glclu58b62lp1elha5cayy, text: "A customer wants to know one thing: **when is it cheap?**\n\n- [x] The cheapest three hours stand out\n- [ ] Tomorrow appears once its prices are known, after 13:00\n- [ ] It reads well on a phone", assignee: "Sam Rivera", tags: [portal, design], color: blue, link: cl8uqyguq8lbwewutfyyi33ae }
  - { id: bwracf1jkec8i0qht86mtg2wy, title: "Say it in words as well", column: 0s1fbhqrdwx8rxtcx07wy0ta8, lane: 9a7glclu58b62lp1elha5cayy, text: "\"Cheapest between 13:00 and 16:00\" above the chart, for who cannot see it or does not want to study one.", assignee: "Sam Rivera", tags: [portal, accessibility] }
  - { id: 5fqc7ula2g91xpkufc0pm8zek, title: "Warn before an expensive evening", column: 0cbn7oke62ntjvdxzp46zabd6, lane: 9a7glclu58b62lp1elha5cayy, text: "One message at most per day, and only for who asked for it.\n\n| When | What |\n| --- | --- |\n| After 14:00 | Tomorrow evening is twice the usual price |", assignee: "Priya Nair", tags: [portal] }
  - { id: 1p6ltxw49e1y5xkdysm3bmijj, title: "Charge the car when it is cheap", column: 9b6j7brnsw2waj641guacsxth, lane: 9a7glclu58b62lp1elha5cayy, text: "Ask five customers with a car first. Do they want us to decide, or only to advise?", tags: [idea] }
  - { id: ck4o270hvtjkyddokbavf6q96, title: "Explain a negative price", column: 9b6j7brnsw2waj641guacsxth, lane: 9a7glclu58b62lp1elha5cayy, text: "It happens on sunny Sundays, and the help desk gets forty calls each time.", tags: [idea, portal] }
  - { id: 75sgvvwtwjnitf86ghio2xqyj, title: "Get the prices of the exchange", column: 9ae1gf0p8j5332n9br0b4jl7m, lane: 9a7glclu58b62lp1elha5cayy, text: "They come once a day for all 24 hours of the next one, and are kept with the day they were **published** on.", assignee: "Jonas Weber", tags: [ingestion] }
  - { id: 7e1yme2uqsfh9fm401m1ga88w, title: "Renew the certificates", column: 0ok0gv4ycufg2duh5god7sv83, text: "They run out on the last day of the month.", assignee: "Jonas Weber", tags: [upkeep], color: red }
  - { id: cq4bgjzl3698oqm3lwtzlmkkz, title: "Write down how we release", column: 9b6j7brnsw2waj641guacsxth, text: "So that nobody has to be asked. Half a page is enough.", assignee: "Mei Tanaka", tags: [upkeep] }
  - { id: 1m1gc1eyo07dhmh9xdqhiyw6k, title: "Take the old night job away", column: 9ae1gf0p8j5332n9br0b4jl7m, text: "Kept for a month after nobody used it.", assignee: "Sam Rivera", tags: [upkeep] }
