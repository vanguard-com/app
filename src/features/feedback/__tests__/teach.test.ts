import { matchTaught, SIGNATURE_LENGTH, Teacher, validFace, type TeachResult } from '../teach';

const face = (values: Record<number, number> = {}) => {
  const scores = new Array<number>(SIGNATURE_LENGTH).fill(0);
  for (const [i, value] of Object.entries(values)) scores[Number(i)] = value;
  return scores;
};
const sad = face({ 3: 0.4, 30: 0.4 }),
  scared = face({ 21: 0.4, 46: 0.4 }),
  angry = face({ 1: 0.4, 2: 0.4 }),
  surprised = face({ 5: 0.4, 25: 0.4 });

function teach(poses: number[][]) {
  const teacher = new Teacher();
  let at = 0,
    pose = 0;
  for (let i = 0; i < 1000; i++) {
    teacher.listen(at);
    const step = teacher.add(poses[pose], (at += 200));
    if (step && typeof step === 'object') return step;
    if (step === 'next') pose++;
  }
  throw new Error('did not finish');
}

it('learns 4 clear looks and tells them apart from each other and from rest', () => {
  const result = teach([face(), sad, scared, angry, surprised]);
  expect(result.learned).toEqual(['sad', 'scared', 'angry', 'surprised']);
  expect(validFace(result.face)).toBe(true);
  expect(matchTaught(result.face, face({ 3: 0.35, 30: 0.42 }))).toBe('sad');
  expect(matchTaught(result.face, scared)).toBe('scared');
  expect(matchTaught(result.face, face())).toBeUndefined();
  // Halfway to rest, or between 2 looks, says nothing.
  expect(matchTaught(result.face, face({ 3: 0.2, 30: 0.2 }))).toBeUndefined();
  expect(matchTaught(result.face, face({ 3: 0.2, 30: 0.2, 21: 0.2, 46: 0.2 }))).toBeUndefined();
});
it('drops looks too close to rest or to an earlier look', () => {
  const result = teach([face(), face({ 3: 0.05 }), scared, angry, scared]);
  expect(result.learned).toEqual(['scared', 'angry']);
  expect(result.unclear).toEqual(['sad', 'surprised']);
  expect(teach([face(), face(), face(), face(), face()]).learned).toEqual([]);
});
it('asks again once, and ignores blinks, gaze and faces it cannot read', () => {
  const teacher = new Teacher();
  let at = 0;
  const run = (pose: number[]): 'next' | 'retry' | TeachResult => {
    teacher.listen(at);
    expect(teacher.add(undefined, (at += 5000))).toBeNull();
    for (;;) {
      const step = teacher.add(pose, (at += 200));
      if (step) return step;
    }
  };
  expect(run(face())).toBe('next');
  expect(teacher.current).toBe('sad');
  expect(run(face({ 9: 1, 10: 1, 15: 1 }))).toBe('retry');
  expect(teacher.current).toBe('sad');
  expect(run(face({ 9: 1, 10: 1, 15: 1 }))).toBe('next');
  expect(teacher.current).toBe('scared');
});
it('rejects damaged saved data', () => {
  expect(validFace(null)).toBe(false);
  expect(validFace({ rest: [1, 2], looks: {} })).toBe(false);
  expect(validFace({ rest: face(), looks: { sad: face({ 3: NaN }) } })).toBe(false);
  expect(validFace({ rest: face(), looks: { sad } })).toBe(true);
});
