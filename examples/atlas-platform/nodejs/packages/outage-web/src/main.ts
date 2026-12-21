interface Outage {
  readonly id: string;
  readonly feeder: string;
  readonly region: string;
  readonly customers: number;
  readonly cause: string;
}
interface Summary {
  readonly outages: number;
  readonly saidi: number;
  readonly saifi: number;
}

/** A row of the table of outages. */
function rowOf(outage: Outage): HTMLTableRowElement {
  const row = document.createElement('tr');
  for (const value of [outage.id, outage.feeder, outage.region, String(outage.customers), outage.cause]) {
    const cell = document.createElement('td');
    cell.textContent = value;
    row.append(cell);
  }
  return row;
}

async function show(): Promise<void> {
  const [outages, summary] = await Promise.all([
    fetch('/api/outages').then(response => response.json() as Promise<Outage[]>),
    fetch('/api/summary').then(response => response.json() as Promise<Summary>),
  ]);
  document.getElementById('summary')!.textContent =
    `${summary.outages} outages: ${summary.saidi.toFixed(1)} minutes without power and ${summary.saifi.toFixed(3)} interruptions per customer.`;
  document.getElementById('outages')!.replaceChildren(...outages.map(rowOf));
}

void show();
