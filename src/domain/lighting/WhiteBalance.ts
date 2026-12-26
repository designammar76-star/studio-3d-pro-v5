const clamp = (value: number, min: number, max: number): number =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : 0;

type Matrix3Rows = [[number, number, number], [number, number, number], [number, number, number]];

const multiply3 = (a: Matrix3Rows, b: Matrix3Rows): Matrix3Rows => {
  const out = [[0, 0, 0], [0, 0, 0], [0, 0, 0]] as Matrix3Rows;
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 3; col += 1) {
      out[row][col] =
        a[row][0] * b[0][col] +
        a[row][1] * b[1][col] +
        a[row][2] * b[2][col];
    }
  }
  return out;
};

const temperatureToXy = (kelvin: number): [number, number] => {
  const t = clamp(kelvin, 1667, 25000);
  const x = t <= 4000
    ? -0.2661239e9 / (t ** 3) - 0.2343580e6 / (t ** 2) + 0.8776956e3 / t + 0.179910
    : -3.0258469e9 / (t ** 3) + 2.1070379e6 / (t ** 2) + 0.2226347e3 / t + 0.240390;
  const y = t <= 2222
    ? -1.1063814 * (x ** 3) - 1.34811020 * (x ** 2) + 2.18555832 * x - 0.20219683
    : t <= 4000
      ? -0.9549476 * (x ** 3) - 1.37418593 * (x ** 2) + 2.09137015 * x - 0.16748867
      : 3.0817580 * (x ** 3) - 5.87338670 * (x ** 2) + 3.75112997 * x - 0.37001483;
  return [x, y];
};

/**
 * Returns a column-major linear-sRGB chromatic-adaptation matrix.
 * Temperature is [-1, 1] (cool daylight to warm tungsten); tint is
 * [-1, 1] (green to magenta). Bradford adaptation preserves neutral at (0, 0).
 */
export function createWhiteBalanceMatrix(temperature: number, tint: number): Float32Array {
  const temp = clamp(temperature, -1, 1);
  const tintValue = clamp(tint, -1, 1);

  if (Math.abs(temp) < 1e-7 && Math.abs(tintValue) < 1e-7) {
    return new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
  }

  const kelvin = temp >= 0 ? 6504 - temp * 4004 : 6504 + -temp * 5496;
  let [targetX, targetY] = temperatureToXy(kelvin);
  targetY = clamp(targetY - tintValue * 0.006, 0.12, 0.85);
  targetX = clamp(targetX, 0.05, 0.75);
  if (targetX + targetY >= 0.98) targetY = 0.98 - targetX;

  const sourceWhite: [number, number, number] = [0.3127 / 0.329, 1, (1 - 0.3127 - 0.329) / 0.329];
  const targetWhite: [number, number, number] = [targetX / targetY, 1, (1 - targetX - targetY) / targetY];

  const bradford: Matrix3Rows = [
    [0.8951, 0.2664, -0.1614],
    [-0.7502, 1.7135, 0.0367],
    [0.0389, -0.0685, 1.0296],
  ];
  const bradfordInverse: Matrix3Rows = [
    [0.9869929, -0.1470543, 0.1599627],
    [0.4323053, 0.5183603, 0.0492912],
    [-0.0085287, 0.0400428, 0.9684867],
  ];
  const rgbToXyz: Matrix3Rows = [
    [0.4124564, 0.3575761, 0.1804375],
    [0.2126729, 0.7151522, 0.0721750],
    [0.0193339, 0.1191920, 0.9503041],
  ];
  const xyzToRgb: Matrix3Rows = [
    [3.2404542, -1.5371385, -0.4985314],
    [-0.9692660, 1.8760108, 0.0415560],
    [0.0556434, -0.2040259, 1.0572252],
  ];

  const sourceCone = [
    bradford[0][0] * sourceWhite[0] + bradford[0][1] * sourceWhite[1] + bradford[0][2] * sourceWhite[2],
    bradford[1][0] * sourceWhite[0] + bradford[1][1] * sourceWhite[1] + bradford[1][2] * sourceWhite[2],
    bradford[2][0] * sourceWhite[0] + bradford[2][1] * sourceWhite[1] + bradford[2][2] * sourceWhite[2],
  ];
  const targetCone = [
    bradford[0][0] * targetWhite[0] + bradford[0][1] * targetWhite[1] + bradford[0][2] * targetWhite[2],
    bradford[1][0] * targetWhite[0] + bradford[1][1] * targetWhite[1] + bradford[1][2] * targetWhite[2],
    bradford[2][0] * targetWhite[0] + bradford[2][1] * targetWhite[1] + bradford[2][2] * targetWhite[2],
  ];
  const scale = [
    targetCone[0] / sourceCone[0],
    targetCone[1] / sourceCone[1],
    targetCone[2] / sourceCone[2],
  ];
  const diagonal: Matrix3Rows = [[scale[0], 0, 0], [0, scale[1], 0], [0, 0, scale[2]]];
  const adaptation = multiply3(bradfordInverse, multiply3(diagonal, bradford));
  const rgbAdaptation = multiply3(xyzToRgb, multiply3(adaptation, rgbToXyz));

  // Matrix3 uniforms are uploaded in column-major order by Three.js.
  return new Float32Array([
    rgbAdaptation[0][0], rgbAdaptation[1][0], rgbAdaptation[2][0],
    rgbAdaptation[0][1], rgbAdaptation[1][1], rgbAdaptation[2][1],
    rgbAdaptation[0][2], rgbAdaptation[1][2], rgbAdaptation[2][2],
  ]);
}
