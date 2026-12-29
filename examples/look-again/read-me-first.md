# Look again

Four things you think you know: a cup of coffee, a night awake, your phone, and an alarm that works. Each looks simple until it is unfolded in the tool that fits it. This is the project of four short videos, one per tool.

## How it is composed

The area **Everyday** holds three of them.

- **A cup of coffee**: a mind map of what one cup is made of, from the seed to the two billion cups of today.
- **Awake at night**: a causal loop diagram. Trying to sleep makes you tense, and tension keeps you awake; the long day after it, with its coffee, is a second loop. Getting up for a while is the way out. Choose Visualize to see it run.
- **What a phone is made of**: a table of fourteen materials, the job each does, and the country that produces the most of it. Choose the view **By country** and look at the first group.

**Ward** is a small .NET program that sends a nurse the name of the patient whose alarm went off. It builds without a warning, and it always names the first patient. Open its Dependencies view: `AlarmDesk` is a singleton, so there is one for as long as the program runs, and it holds an `IPatientFile`, which is scoped, so made for one request. The view marks that line in red, and Problems says why. In `Program.cs`, change `AddSingleton<AlarmDesk>` to `AddScoped<AlarmDesk>` and read the dependencies again.

## What it is not

The hospital, its patients and its program are made up. The causal loop diagram is a sketch of one well-known advice and no medical advice: who sleeps badly for weeks had better ask a doctor. The table names the largest producer of each material and not where the material in your phone came from; for gold, copper, silver and tin the largest producer makes less than half of the total. .NET itself refuses such a dependency when the program runs in its Development environment, but not in Production.

## Where the figures come from

The figures were checked on 29 December 2026 in the extracts a search engine gives of these pages, not in the pages themselves.

- [Water Footprint Network](https://www.waterfootprint.org/), about 140 litres of water for one cup of 125 ml, most of it for growing the plant; the way it is counted is debated
- [Enveritas](https://www.enveritas.org/), 12.5 million coffee farms, most of them small
- [Wikipedia](https://en.wikipedia.org/wiki/Lloyd%27s_Coffee_House), Lloyd's Coffee House in London, first mentioned in 1688, where ships were insured
- [Wikipedia](https://en.wikipedia.org/wiki/Cognitive_behavioral_therapy_for_insomnia), stimulus control: get out of bed when sleep does not come, and go back when sleepy
- [U.S. Geological Survey, Mineral Commodity Summaries](https://www.usgs.gov/centers/national-minerals-information-center/mineral-commodity-summaries), the largest producer of each material
