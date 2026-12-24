# Outage map

The map of the open outages, as a component for the pages of the portal. It draws the regions of the grid, and a marker for every outage: red where the power is off, amber where work is planned.

## Use

    import { OutageMap } from '@atlas/outage-map';
    import '@atlas/outage-map/outage-map.css';

    <OutageMap source="/api/outages" region="North" refreshSeconds={60} onSelect={outage => open(outage.id)} />

## Properties

| Property | Type | What it is for |
|---|---|---|
| source | string | Where the outages are read from |
| region | string, optional | Shows one region alone |
| refreshSeconds | number, 60 unless given | How often the outages are read again |
| onSelect | (outage: Outage) => void, optional | Called when a marker is chosen |

Without a source the map draws its regions and says that it has no data.

## Colours

The map takes the colours of the page it is on (`--ds-surface`, `--ds-danger` and the like) and has its own where the page names none.

## Scripts

- npm run build: checks the types and builds dist
- npm test: the tests, with Vitest
- npm run storybook: the stories, on port 6006
