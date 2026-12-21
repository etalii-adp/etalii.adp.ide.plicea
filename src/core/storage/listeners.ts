/* A set of listeners: one is added and can be taken away again, and all of them are told. Whoever is told may add or
   take away a listener while it is told. */
export class Listeners<Told extends unknown[] = []> {
  private readonly all = new Set<(...told: Told) => void>();
  /* adds a listener, and hands back how it is taken away */
  add(listener: (...told: Told) => void): () => void {
    this.all.add(listener);
    return () => {
      this.all.delete(listener);
    };
  }
  tell(...told: Told): void {
    for (const listener of [...this.all]) {
      listener(...told);
    }
  }
}
