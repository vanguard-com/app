import { render } from '@testing-library/react-native';
import { Circle } from 'react-native-svg';
import { FloorLight, Meter, RimLight } from '../Sapphire';

it.each([0, 50, 92, 100])('paints only the measured portion at %i percent', (value) => {
  const view = render(<Meter value={value} light={false} />);
  const progress = view
    .UNSAFE_getAllByType(Circle)
    .filter((c) => c.props.stroke === 'url(#measure)');
  if (value === 0) {
    expect(progress).toHaveLength(0);
    return;
  }
  expect(progress).toHaveLength(1);
  const { r, rotation, strokeDasharray, strokeLinecap } = progress[0].props;
  expect(rotation).toBe(-90);
  expect(strokeLinecap).toBe('round');
  if (value === 100) expect(strokeDasharray).toBeUndefined();
  else expect(strokeDasharray[0]).toBeCloseTo((2 * Math.PI * r * value) / 100);
});

it('keeps the indicator when decorative light is reduced', () => {
  const view = render(<Meter solid value={50} light={false} />);
  const circles = view.UNSAFE_getAllByType(Circle);
  expect(circles).toHaveLength(2);
  expect(circles[1].props.strokeDasharray[0]).toBeCloseTo(Math.PI * circles[1].props.r);
});

it.each([
  <Meter key="meter" value={50} light={false} />,
  <FloorLight key="floor" camera />,
  <RimLight key="rim" />,
])('keeps decorative layers out of navigation and touch handling %#', (element) => {
  expect(render(element).root.props).toMatchObject({
    accessible: false,
    accessibilityElementsHidden: true,
    importantForAccessibility: 'no-hide-descendants',
    pointerEvents: 'none',
  });
});
