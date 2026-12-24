import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  LinearGradient,
  RadialGradient,
  Rect,
  Stop,
} from 'react-native-svg';
import { darkPalette, sapphire as s } from '@/theme';

// Decoration lives underneath native controls. Keep the whole SVG tree out of focus order.
const decoration = {
  pointerEvents: 'none',
  accessible: false,
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
} as const;

// A lit planet with a dark moon sliding across it, inside wide dark rings. The middle stays black
// so white labels keep full contrast.
export const Eclipse = memo(function Eclipse() {
  return (
    <View {...decoration} style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox="0 0 400 400">
        <Defs>
          <RadialGradient id="ring" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0.6" stopColor={s.ring[0]} stopOpacity="0" />
            <Stop offset="1" stopColor={s.ring[0]} stopOpacity="0.85" />
          </RadialGradient>
          <LinearGradient id="ringEdge" x1="0%" y1="100%" x2="100%" y2="0%">
            <Stop offset="0" stopColor={s.ring[1]} stopOpacity="0.35" />
            <Stop offset="1" stopColor={s.ring[1]} />
          </LinearGradient>
          <RadialGradient id="corona" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0.3" stopColor={s.blue} stopOpacity="0.75" />
            <Stop offset="0.62" stopColor={s.cobalt} stopOpacity="0.3" />
            <Stop offset="1" stopColor={s.cobalt} stopOpacity="0" />
          </RadialGradient>
          <RadialGradient id="planet" cx="76%" cy="22%" rx="92%" ry="92%">
            <Stop offset="0" stopColor={s.ice} />
            <Stop offset="0.16" stopColor={s.sky} />
            <Stop offset="0.42" stopColor={s.blue} />
            <Stop offset="0.72" stopColor={s.cobalt} />
            <Stop offset="1" stopColor={s.midnight} />
          </RadialGradient>
          <RadialGradient id="moon" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0" stopColor={darkPalette.background} />
            <Stop offset="0.8" stopColor={darkPalette.background} />
            <Stop offset="0.93" stopColor={darkPalette.background} stopOpacity="0.72" />
            <Stop offset="1" stopColor={darkPalette.background} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        {[196, 179, 162].map((r) => (
          <Circle
            key={r}
            cx="200"
            cy="200"
            r={r}
            fill="url(#ring)"
            stroke="url(#ringEdge)"
            strokeWidth="1"
          />
        ))}
        <Circle cx="222" cy="178" r="168" fill="url(#corona)" />
        <Circle cx="200" cy="200" r="142" fill="url(#planet)" />
        <Circle cx="187" cy="213" r="145" fill="url(#moon)" />
      </Svg>
    </View>
  );
});

// Fixed positions, so the sky never moves or flickers. Each row is x, y and size.
const STARS = [
  [4, 9, 1.4],
  [13, 21, 0.8],
  [22, 5, 0.9],
  [31, 16, 0.7],
  [44, 11, 1],
  [57, 4, 0.7],
  [66, 18, 1.2],
  [78, 9, 0.8],
  [90, 15, 1.5],
  [96, 27, 0.8],
  [7, 34, 0.9],
  [2, 47, 1.2],
  [94, 41, 0.9],
  [98, 55, 1.4],
  [5, 61, 0.8],
  [11, 70, 1.3],
  [27, 66, 0.7],
  [73, 68, 1],
  [88, 63, 0.7],
  [93, 74, 1.2],
  [3, 81, 0.9],
  [18, 86, 0.7],
  [84, 84, 0.8],
  [97, 90, 1.1],
  [50, 71, 0.8],
  [38, 78, 1],
  [62, 80, 0.7],
] as const;
export const Stars = memo(function Stars() {
  return (
    <View {...decoration} style={StyleSheet.absoluteFill}>
      {STARS.map(([x, y, size]) => (
        <View
          key={`${x}-${y}`}
          style={{
            position: 'absolute',
            left: `${x}%`,
            top: `${y}%`,
            width: size * 2,
            height: size * 2,
            borderRadius: size,
            backgroundColor: s.ice,
            opacity: 0.2 + size * 0.25,
          }}
        />
      ))}
    </View>
  );
});

export const Underlight = memo(function Underlight({ small = false }: { small?: boolean }) {
  return (
    <View
      {...decoration}
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        height: small ? 26 : 190,
        bottom: small ? -13 : 0,
      }}
    >
      <Svg width="100%" height="100%" viewBox="0 0 360 100" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id="light">
            <Stop
              offset="0"
              stopColor={small ? s.sky : s.blue}
              stopOpacity={small ? '0.88' : '0.95'}
            />
            <Stop
              offset="0.21"
              stopColor={small ? s.blue : s.cobalt}
              stopOpacity={small ? '0.68' : '0.86'}
            />
            <Stop offset="0.58" stopColor={s.cobalt} stopOpacity={small ? '0.26' : '0.42'} />
            <Stop offset="1" stopColor={s.cobalt} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Ellipse
          cx="180"
          cy={small ? 50 : 104}
          rx={small ? 117 : 260}
          ry={small ? 50 : 100}
          fill="url(#light)"
        />
        {small ? <Ellipse cx="180" cy="50" rx="76" ry="5" fill="url(#light)" /> : null}
      </Svg>
    </View>
  );
});

// Only the bottom 11% is painted. The light centre is just beyond the screen at 102%.
export const FloorLight = memo(function FloorLight({ camera = false }: { camera?: boolean }) {
  return (
    <View
      {...decoration}
      style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: '11%' }}
    >
      <Svg width="100%" height="100%" viewBox="0 0 100 11" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id="pool">
            <Stop offset="0" stopColor={s.floor[0]} />
            <Stop offset="0.25" stopColor={s.floor[1]} stopOpacity="0.75" />
            <Stop offset="0.64" stopColor={s.floor[2]} stopOpacity="0.35" />
            <Stop offset="1" stopColor={s.floor[2]} stopOpacity="0" />
          </RadialGradient>
          <LinearGradient id="shade" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0" stopColor={darkPalette.background} stopOpacity="0" />
            <Stop offset="1" stopColor={darkPalette.background} stopOpacity="0.94" />
          </LinearGradient>
        </Defs>
        {camera ? <Rect width="100" height="11" fill="url(#shade)" /> : null}
        <Ellipse cx="50" cy="13" rx="46" ry="13" fill="url(#pool)" />
      </Svg>
    </View>
  );
});

export const RimLight = memo(function RimLight() {
  return (
    <View
      {...decoration}
      style={{ position: 'absolute', bottom: -1, height: 10, left: '18%', right: '18%' }}
    >
      <Svg width="100%" height="100%" viewBox="0 0 100 10" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id="glint">
            <Stop offset="0" stopColor={s.disk[0]} />
            <Stop offset="0.18" stopColor={s.disk[1]} />
            <Stop offset="0.52" stopColor={s.disk[2]} stopOpacity="0.82" />
            <Stop offset="1" stopColor={s.disk[2]} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Ellipse cx="50" cy="10" rx="50" ry="10" fill="url(#glint)" opacity="0.42" />
        <Ellipse cx="50" cy="9" rx="48" ry="1.4" fill="url(#glint)" />
      </Svg>
    </View>
  );
});

// Radius 86, 10-unit stroke, original 210-unit layout. Extra canvas is only for the
// fading contours. The live arc rotates from three o'clock to twelve, including its paint.
const radius = 86;
const circumference = 2 * Math.PI * radius;
const contours = [1.12, 1.3, 1.48];

export const Meter = memo(function Meter({
  value,
  light,
  solid = false,
}: {
  value: number;
  light: boolean;
  solid?: boolean;
}) {
  const arc = Math.min(1, Math.max(0, value / 100));
  const glow = !light && !solid;
  const paint = light ? s.cobalt : solid ? s.ice : 'url(#measure)';
  return (
    <View
      {...decoration}
      style={{ position: 'absolute', width: '130%', height: '130%', top: '-15%', left: '-15%' }}
    >
      <Svg width="100%" height="100%" viewBox="-31.5 -31.5 273 273">
        <Defs>
          <LinearGradient id="measure" x1="100%" x2="0%" y1="50%" y2="50%">
            <Stop offset="0" stopColor={s.progress[0]} />
            <Stop offset="0.5" stopColor={s.progress[1]} />
            <Stop offset="1" stopColor={s.progress[2]} />
          </LinearGradient>
          <RadialGradient id="disk" cx="50%" cy="0%" rx="55%" ry="36%">
            {[0, 0.12, 0.36, 0.68, 1].map((offset, i) => (
              <Stop key={offset} offset={offset} stopColor={s.disk[i]} />
            ))}
          </RadialGradient>
          <LinearGradient id="reflection" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0" stopColor={s.disk[0]} />
            <Stop offset="0.16" stopColor={s.sky} stopOpacity="0" />
          </LinearGradient>
          <RadialGradient id="contour">
            <Stop offset="0.80" stopColor={s.sky} stopOpacity="0" />
            <Stop offset="0.97" stopColor={s.sky} stopOpacity="0.04" />
            <Stop offset="1" stopColor={s.ice} stopOpacity="0.07" />
          </RadialGradient>
          <LinearGradient id="fade" x1="0" x2="0" y1="1" y2="209" gradientUnits="userSpaceOnUse">
            <Stop offset="0" stopColor={s.ice} stopOpacity="0" />
            <Stop offset="0.26" stopColor={s.ice} />
            <Stop offset="0.74" stopColor={s.ice} />
            <Stop offset="1" stopColor={s.ice} stopOpacity="0" />
          </LinearGradient>
        </Defs>
        {glow
          ? contours.map((scale, i) => (
              <Circle
                key={scale}
                cx="105"
                cy="105"
                r={91 * scale}
                stroke="url(#fade)"
                strokeOpacity={[0.08, 0.05, 0.03][i]}
                strokeWidth={1}
                fill="url(#contour)"
                fillOpacity={[1, 0.68, 0.42][i]}
              />
            ))
          : null}
        <Circle
          cx="105"
          cy="105"
          r={radius}
          fill="none"
          stroke={light ? darkPalette.textSecondary : s.track}
          strokeWidth="10"
        />
        {/* Always update the dash, even for a full turn. Native SVG can retain a previous dash if omitted. */}
        {arc > 0
          ? (glow ? [42, 32, 24, 17, 13, 10] : [10]).map((width, i) => (
              <Circle
                key={width}
                cx="105"
                cy="105"
                r={radius}
                rotation={-90}
                origin="105,105"
                stroke={width === 10 ? paint : s.disk[2]}
                fill="none"
                strokeWidth={width}
                strokeOpacity={width === 10 ? 1 : [0.025, 0.045, 0.085, 0.16, 0.2][i]}
                strokeLinecap="round"
                strokeDasharray={[circumference * arc, circumference]}
              />
            ))
          : null}
        {glow ? (
          <Circle
            cx="105"
            cy="105"
            r="78"
            fill="url(#disk)"
            stroke="url(#reflection)"
            strokeWidth="1.3"
          />
        ) : null}
      </Svg>
    </View>
  );
});

export function Viewfinder({ side, inset = 0 }: { side: number; inset?: number }) {
  return (
    <View {...decoration} style={StyleSheet.absoluteFill}>
      {(['tl', 'tr', 'bl', 'br'] as const).map((pos) => (
        <View
          key={pos}
          style={{
            position: 'absolute',
            width: side,
            height: side,
            borderColor: darkPalette.textPrimary,
            shadowColor: darkPalette.shadow,
            shadowOpacity: 1,
            shadowRadius: 2,
            shadowOffset: { width: 0, height: 1 },
            ...(pos[0] === 't'
              ? { top: 0, borderTopWidth: 4 }
              : { bottom: 0, borderBottomWidth: 4 }),
            ...(pos[1] === 'l'
              ? { left: inset, borderLeftWidth: 4 }
              : { right: inset, borderRightWidth: 4 }),
            borderTopLeftRadius: pos === 'tl' ? 12 : 0,
            borderTopRightRadius: pos === 'tr' ? 12 : 0,
            borderBottomLeftRadius: pos === 'bl' ? 12 : 0,
            borderBottomRightRadius: pos === 'br' ? 12 : 0,
          }}
        />
      ))}
    </View>
  );
}
