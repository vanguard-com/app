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
import { darkPalette, sapphire as s, useSolidControls } from '@/theme';

// Decoration lives underneath native controls. Keep the whole SVG tree out of focus order.
const decoration = {
  pointerEvents: 'none',
  accessible: false,
  accessibilityElementsHidden: true,
  importantForAccessibility: 'no-hide-descendants',
} as const;

export const Eclipse = memo(function Eclipse() {
  return (
    <View {...decoration} style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox="0 0 400 400">
        <Defs>
          <RadialGradient id="halo">
            <Stop stopColor={s.ice} offset="0" />
            <Stop stopColor={s.blue} stopOpacity={0.9} offset="0.21" />
            <Stop stopColor={s.cobalt} stopOpacity={0.34} offset="0.53" />
            <Stop stopColor={s.cobalt} stopOpacity={0} offset="1" />
          </RadialGradient>
          <LinearGradient id="rim" x1="12%" y1="88%" x2="86%" y2="14%">
            <Stop offset="0" stopColor={s.sky} />
            <Stop offset="0.13" stopColor={s.cobalt} />
            <Stop offset="0.38" stopColor={s.midnight} />
            <Stop offset="0.58" stopColor={s.midnight} />
            <Stop offset="0.85" stopColor={s.blue} />
            <Stop offset="0.96" stopColor={s.ice} />
            <Stop offset="1" stopColor={darkPalette.textPrimary} />
          </LinearGradient>
          <RadialGradient id="moon" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0.2" stopColor={darkPalette.background} />
            <Stop offset="0.78" stopColor={s.midnight} stopOpacity={0.26} />
            <Stop offset="1" stopColor={s.blue} stopOpacity="0.13" />
          </RadialGradient>
          <LinearGradient id="crescent" x1="15%" y1="85%" x2="85%" y2="15%">
            <Stop offset="0" stopColor={s.blue} stopOpacity="0.46" />
            <Stop offset="0.09" stopColor={s.midnight} stopOpacity="0.28" />
            <Stop offset="0.4" stopColor={darkPalette.background} />
            <Stop offset="0.81" stopColor={darkPalette.background} stopOpacity="0.2" />
            <Stop offset="0.94" stopColor={s.cobalt} stopOpacity="0.55" />
            <Stop offset="1" stopColor={s.sky} />
          </LinearGradient>
        </Defs>
        {[192, 173].map((r) => (
          <Circle
            key={r}
            cx="200"
            cy="200"
            r={r}
            stroke="url(#rim)"
            strokeOpacity="0.32"
            fill="url(#moon)"
            opacity="0.58"
          />
        ))}
        <Circle cx="310" cy="90" r="92" fill="url(#halo)" />
        <Circle cx="90" cy="310" r="72" opacity="0.46" fill="url(#halo)" />
        <Circle cx="200" cy="200" r="154" fill={darkPalette.background} />
        <Circle cx="200" cy="200" r="154" fill="url(#moon)" />
        <Circle
          cx="200"
          cy="200"
          r="154"
          fill="url(#crescent)"
          stroke="url(#rim)"
          strokeWidth="2"
        />
        <Circle cx="310" cy="90" r="39" opacity="0.37" fill="url(#halo)" />
      </Svg>
      {/* The disc is 77% of the artwork. Light inside its edge makes it a lens. */}
      <View
        style={{
          position: 'absolute',
          top: '11.5%',
          left: '11.5%',
          width: '77%',
          height: '77%',
          borderRadius: 999,
          boxShadow: s.orbLight,
        }}
      />
    </View>
  );
});

// x and y in percent, then radius and opacity. Fixed, so nothing moves or flickers.
const stars = [
  [6, 13, 1.1, 0.5],
  [17, 21, 0.7, 0.35],
  [31, 14, 0.8, 0.4],
  [46, 18, 0.6, 0.3],
  [62, 12.5, 1, 0.45],
  [79, 19, 0.7, 0.35],
  [94, 15, 0.8, 0.4],
  [3, 31, 0.8, 0.4],
  [96, 29, 1.2, 0.5],
  [4, 47, 0.6, 0.3],
  [97, 44, 0.7, 0.35],
  [2.5, 60, 1.1, 0.45],
  [96.5, 58, 0.8, 0.4],
  [9, 68, 0.8, 0.4],
  [27, 71, 0.6, 0.3],
  [51, 69, 0.9, 0.4],
  [73, 72, 0.7, 0.35],
  [91, 67, 1.1, 0.5],
  [3, 82, 0.7, 0.35],
  [97, 80, 0.8, 0.4],
] as const;

/** Faint night sky behind sparse screens. Left out when the phone asks for more contrast. */
export const Stars = memo(function Stars() {
  if (useSolidControls()) return null;
  return (
    <View {...decoration} testID="stars" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        {stars.map(([x, y, r, opacity]) => (
          <Circle
            key={`${x}-${y}`}
            cx={`${x}%`}
            cy={`${y}%`}
            r={r}
            fill={s.ice}
            fillOpacity={opacity}
          />
        ))}
      </Svg>
    </View>
  );
});

const falloff = [
  [0, 1],
  [0.3, 0.62],
  [0.6, 0.2],
  [0.82, 0.05],
  [1, 0],
] as const;

/** Soft coloured light behind pages: high on the right, halfway on the left and along the floor. */
export const Ambient = memo(function Ambient() {
  if (useSolidControls()) return null;
  return (
    <View {...decoration} testID="ambient" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox="0 0 100 200" preserveAspectRatio="none">
        <Defs>
          {s.ambient.map((color, i) => (
            <RadialGradient key={color} id={`ambient${i}`}>
              {falloff.map(([offset, strength]) => (
                <Stop
                  key={offset}
                  offset={offset}
                  stopColor={color}
                  stopOpacity={strength * s.ambientOpacity}
                />
              ))}
            </RadialGradient>
          ))}
          <RadialGradient id="floorlight">
            <Stop offset="0" stopColor={s.sky} stopOpacity="0.85" />
            <Stop offset="0.2" stopColor={s.blue} stopOpacity="0.6" />
            <Stop offset="0.55" stopColor={s.cobalt} stopOpacity="0.24" />
            <Stop offset="1" stopColor={s.cobalt} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Ellipse cx="96" cy="38" rx="62" ry="58" fill="url(#ambient0)" />
        <Ellipse cx="0" cy="96" rx="58" ry="56" fill="url(#ambient1)" />
        <Ellipse cx="88" cy="150" rx="60" ry="52" fill="url(#ambient2)" />
        <Ellipse cx="50" cy="205" rx="64" ry="25" fill="url(#floorlight)" />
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
