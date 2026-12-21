import { fileURLToPath } from 'node:url';
import { CUSTOMERS_SERVED, SAMPLE_OUTAGES } from './sample.ts';
import { outageServer } from './server.ts';

const port = Number(process.env.PORT ?? 3080);
const web = fileURLToPath(new URL('../../outage-web/', import.meta.url));

outageServer({ outages: SAMPLE_OUTAGES, customersServed: CUSTOMERS_SERVED, web }).listen(port, () => {
  console.log(`The outages of the Atlas grid are served at http://localhost:${port}/`);
});
