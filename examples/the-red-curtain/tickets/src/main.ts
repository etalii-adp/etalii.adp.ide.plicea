import { composeBoxOffice } from './composition.ts';

const office = composeBoxOffice();
console.log(await office.giveBack(process.argv[2] ?? 'RED-0001', new Date()));
