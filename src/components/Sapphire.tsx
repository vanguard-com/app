import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Ellipse, LinearGradient, RadialGradient, Stop } from 'react-native-svg';
import { darkPalette, sapphire as s } from '@/theme';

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
        height: small ? 26 : 104,
        bottom: small ? -13 : 0,
      }}
    >
      <Svg width="100%" height="100%" viewBox="0 0 360 100" preserveAspectRatio="none">
        <Defs>
          <RadialGradient id="light">
            <Stop offset="0" stopColor={s.sky} stopOpacity="0.88" />
            <Stop offset="0.21" stopColor={s.blue} stopOpacity="0.68" />
            <Stop offset="0.58" stopColor={s.cobalt} stopOpacity="0.26" />
            <Stop offset="1" stopColor={s.cobalt} stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Ellipse
          cx="180"
          cy={small ? 50 : 109}
          rx={small ? 117 : 180}
          ry={small ? 50 : 109}
          fill="url(#light)"
        />
        {small ? <Ellipse cx="180" cy="50" rx="76" ry="5" fill="url(#light)" /> : null}
      </Svg>
    </View>
  );
});

export function Meter({ value, light }: { value: number; light: boolean }) {
  const circumference = 2 * Math.PI * 86;
  const arc = Math.min(1, Math.max(0, value / 100));
  return (
    <View {...decoration} style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox="0 0 210 210">
        <Defs>
          <LinearGradient id="measure" x1="0%" x2="80%" y1="100%" y2="0%">
            <Stop offset="0" stopColor={s.cobalt} />
            <Stop offset="0.5" stopColor={s.blue} />
            <Stop offset="1" stopColor={light ? s.cobalt : s.sky} />
          </LinearGradient>
        </Defs>
        <Circle
          cx="105"
          cy="105"
          r="86"
          fill="none"
          stroke={light ? darkPalette.textSecondary : darkPalette.divider}
          strokeWidth="10"
        />
        {arc > 0
          ? [30, 21, 14, 10].map((width, i) => (
              <Circle
                key={width}
                cx="105"
                cy="105"
                r="86"
                rotation="-90"
                origin="105,105"
                stroke="url(#measure)"
                fill="none"
                strokeWidth={width}
                strokeOpacity={[0.045, 0.09, 0.19, 1][i]}
                strokeLinecap={arc < 0.03 || arc > 0.97 ? 'butt' : 'round'}
                strokeDasharray={[circumference * arc, circumference]}
              />
            ))
          : null}
      </Svg>
    </View>
  );
}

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
