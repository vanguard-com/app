export const LIGHTING = {
  gridSize: 32,
  intervalMs: 500,
  staleMs: 1500,
  settleMs: 1000,
  dark: 60,
  // Even very dark skin measures brighter than this in usable light.
  darkestFace: 35,
  // A moderate difference counts only with a near-white light source behind the face.
  brightSource: 225,
  brightSourceShare: 0.08,
  backlightRatio: 1.45,
  backlightDifference: 35,
  // Without a visible source, wait for a silhouette. An evenly lit dark skin tone
  // against a white wall can measure almost 3 times darker than the wall.
  silhouetteRatio: 3.2,
  silhouetteDifference: 60,
  shadowRatio: 1.5,
  shadowDifference: 30,
  minimumFaceCells: 16,
  scanBinDegrees: 10,
  scanCoverageBins: 30,
  scanTimeoutMs: 90_000,
  sensorStaleMs: 1000,
  alignmentDegrees: 10,
  alignmentMs: 700,
} as const;
