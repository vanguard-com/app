import { useEffect, useState } from 'react';
import { AccessibilityInfo, Platform } from 'react-native';

const ios = Platform.OS === 'ios';

// Use the installed rounded system face on iOS. Keep Android's native fallback and scaling.
export const captureFont = ios ? { fontFamily: 'ui-rounded' } : {};

/** Keep high contrast and reduced transparency independent if both are enabled. */
export function useSolidControls() {
  const [contrast, setContrast] = useState(false);
  const [opaque, setOpaque] = useState(false);
  useEffect(() => {
    let live = true;
    let contrastChanged = false;
    let opacityChanged = false;
    const contrastListener = AccessibilityInfo.addEventListener(
      ios ? 'darkerSystemColorsChanged' : 'highTextContrastChanged',
      (enabled) => {
        contrastChanged = true;
        setContrast(enabled);
      },
    );
    const opacityListener = ios
      ? AccessibilityInfo.addEventListener('reduceTransparencyChanged', (enabled) => {
          opacityChanged = true;
          setOpaque(enabled);
        })
      : undefined;
    const current = ios
      ? AccessibilityInfo.isDarkerSystemColorsEnabled()
      : AccessibilityInfo.isHighTextContrastEnabled();
    current
      .then((value) => {
        if (live && !contrastChanged) setContrast(value);
      })
      .catch(() => {});
    if (ios)
      AccessibilityInfo.isReduceTransparencyEnabled()
        .then((value) => {
          if (live && !opacityChanged) setOpaque(value);
        })
        .catch(() => {});
    return () => {
      live = false;
      contrastListener.remove();
      opacityListener?.remove();
    };
  }, []);
  return contrast || opaque;
}
