import type { Rng } from '@Infrastructure/random/rng';

/** 2D noise function, roughly in [-1, 1]. */
export type Noise2D = (x: number, y: number) => number;

export type FractalNoiseOptions = {
  octaves: number;
  persistence: number;
  lacunarity: number;
};

const GRADIENTS: readonly (readonly [number, number])[] = [
  [1, 0], [-1, 0], [0, 1], [0, -1],
  [Math.SQRT1_2, Math.SQRT1_2], [-Math.SQRT1_2, Math.SQRT1_2],
  [Math.SQRT1_2, -Math.SQRT1_2], [-Math.SQRT1_2, -Math.SQRT1_2],
];

/** Classic 2D Perlin noise with a permutation table shuffled by the given RNG. Zero at lattice points. */
export function createPerlin2D(rng: Rng): Noise2D {
  const base = rng.shuffle(Array.from({ length: 256 }, (_, i) => i));
  const perm = new Uint8Array(512);
  for (let i = 0; i < 512; i += 1) {
    perm[i] = base[i & 255]!;
  }

  const corner = (ix: number, iy: number, dx: number, dy: number): number => {
    const gradient = GRADIENTS[perm[perm[ix & 255]! + (iy & 255)]! & 7]!;
    return gradient[0] * dx + gradient[1] * dy;
  };

  return (x, y) => {
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = x - x0;
    const fy = y - y0;
    const u = fade(fx);
    const v = fade(fy);
    const n00 = corner(x0, y0, fx, fy);
    const n10 = corner(x0 + 1, y0, fx - 1, fy);
    const n01 = corner(x0, y0 + 1, fx, fy - 1);
    const n11 = corner(x0 + 1, y0 + 1, fx - 1, fy - 1);
    // Max magnitude of 2D Perlin with unit gradients is √2/2; scale to roughly [-1, 1].
    return lerp(lerp(n00, n10, u), lerp(n01, n11, u), v) * Math.SQRT2;
  };
}

/** Sum of octaves normalized by total amplitude; stays in the noise range. */
export function fractalNoise2D(noise: Noise2D, x: number, y: number, options: FractalNoiseOptions): number {
  let amplitude = 1;
  let frequency = 1;
  let sum = 0;
  let totalAmplitude = 0;
  for (let octave = 0; octave < options.octaves; octave += 1) {
    sum += noise(x * frequency, y * frequency) * amplitude;
    totalAmplitude += amplitude;
    amplitude *= options.persistence;
    frequency *= options.lacunarity;
  }
  return sum / totalAmplitude;
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
