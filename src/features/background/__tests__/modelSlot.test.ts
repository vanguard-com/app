import { ModelSlot } from '../modelSlot';

const flush = async () => {
  for (let i = 0; i < 80; i++) await Promise.resolve();
};
it('loads one model at a time however fast modes change, and reuses the abandoned one', async () => {
  const free = jest.fn();
  const slot = new ModelSlot<string>(free);
  const finish: ((value: string) => void)[] = [];
  const load = jest.fn(() => new Promise<string>((resolve) => finish.push(resolve)));
  const wanted = Array.from({ length: 10 }, () => true);
  const results = wanted.map((_, i) => slot.take(load, () => wanted[i]));
  // 9 quick taps away and back leave only the last request waiting.
  wanted.fill(false, 0, 9);
  await flush();
  finish.forEach((done) => done('model'));
  await flush();
  finish.forEach((done) => done('model'));
  expect(await Promise.all(results)).toEqual([...Array(9).fill(null), 'model']);
  expect(load).toHaveBeenCalledTimes(1);
  expect(free).not.toHaveBeenCalled();
});
it('keeps a load finished too late, frees one that no longer fits, and recovers after an error', async () => {
  const free = jest.fn();
  const slot = new ModelSlot<string>(free);
  let wanted = true;
  const first = slot.take(
    async () => {
      wanted = false;
      return 'small';
    },
    () => wanted,
  );
  expect(await first).toBeNull();
  expect(
    await slot.take(
      async () => 'large',
      () => true,
      (spare) => spare === 'large',
    ),
  ).toBe('large');
  expect(free).toHaveBeenCalledWith('small');
  await expect(
    slot.take(
      () => Promise.reject(new Error('memory')),
      () => true,
    ),
  ).rejects.toThrow();
  expect(
    await slot.take(
      async () => 'again',
      () => true,
    ),
  ).toBe('again');
});
it('frees everything once the screen closes', async () => {
  const free = jest.fn();
  const slot = new ModelSlot<string>(free);
  let wanted = true;
  const late = slot.take(
    async () => {
      wanted = false;
      slot.close();
      return 'late';
    },
    () => wanted,
  );
  expect(await late).toBeNull();
  expect(free).toHaveBeenCalledWith('late');
});
