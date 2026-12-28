export interface Post {
  send(to: string, text: string): void;
}

export class ConsolePost implements Post {
  send(to: string, text: string): void {
    console.log(`To ${to}: ${text}`);
  }
}
