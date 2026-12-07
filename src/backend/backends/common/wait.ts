/* a pause: a backend that is slow on purpose, and an agent that takes its time to answer */
export const wait = (milliseconds: number): Promise<void> => new Promise(done => setTimeout(done, milliseconds));
