// One queue for the whole app: objects, faces, posture and scene descriptions load after each other, never together.
let queue: Promise<unknown> = Promise.resolve();
/** A load stuck for this long no longer holds up the others. */
export const STUCK_MS = 20_000;
export function loadInTurn<T>(load: () => Promise<T>): Promise<T> {
  const run = queue.then(load);
  // The clock starts when this load does, not while it waits for its turn.
  queue = queue.then(
    () =>
      new Promise<void>((resolve) => {
        const timer = setTimeout(resolve, STUCK_MS);
        const done = () => {
          clearTimeout(timer);
          resolve();
        };
        run.then(done, done);
      }),
  );
  return run;
}

/**
 * Loads one model at a time. Switching modes quickly used to start a new load on every tap, so several copies of
 * the same models filled the memory together. A load nobody waits for any more is kept for the next request.
 */
export class ModelSlot<T> {
  private spare: T | null = null;
  private closed = false;
  constructor(private readonly free: (value: T) => void) {}

  /** Resolves to null when `wanted` turns false first. */
  take(
    load: () => Promise<T>,
    wanted: () => boolean,
    fits: (spare: T) => boolean = () => true,
  ): Promise<T | null> {
    return loadInTurn(async () => {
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
