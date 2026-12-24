/** Writes down what is asked of the service. */
export interface RequestLog {
  asked(path: string): void;
}

/** Writes it to the console, with the time. */
export class ConsoleRequestLog implements RequestLog {
  asked(path: string): void {
    console.log(`${new Date().toISOString()} ${path}`);
  }
}
