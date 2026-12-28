/**
 * Loads one model at a time. Switching modes quickly used to start a new load on every tap, so several copies of
 * the same models filled the memory together. A load nobody waits for any more is kept for the next request.
 */
export class ModelSlot<T> {
  private tail: Promise<unknown> = Promise.resolve();
  private spare: T | null = null;
  private closed = false;
  constructor(private readonly free: (value: T) => void) {}

  /** Resolves to null when `wanted` turns false first. */
  take(
    load: () => Promise<T>,
    wanted: () => boolean,
    fits: (spare: T) => boolean = () => true,
  ): Promise<T | null> {
    const run = this.tail.then(async () => {
      if (!wanted()) return null;
      const spare = this.spare;
      this.spare = null;
      if (spare) {
        if (fits(spare)) return spare;
        this.free(spare);
      }
      const value = await load();
      if (wanted()) return value;
      if (this.closed) this.free(value);
      else this.spare = value;
      return null;
    });
    this.tail = run.catch(() => {});
    return run;
  }
  open() {
    this.closed = false;
  }
  close() {
    this.closed = true;
    if (this.spare) this.free(this.spare);
    this.spare = null;
  }
}
