import { createPerlin2D, fractalNoise2D } from '@Infrastructure/noise/perlin2d';
import { createRng } from '@Infrastructure/random/rng';
import { describe, expect, it } from 'vitest';

const samples = (seed: number): number[] => {
  const noise = createPerlin2D(createRng(seed));
  const values: number[] = [];
  for (let i = 0; i < 2000; i += 1) {
    values.push(noise(i * 0.137 + 0.5, i * 0.071 + 0.25));
  }
  return values;
};

describe('createPerlin2D', () => {
  it('is deterministic for the same RNG seed', () => {
    expect(samples(4)).toEqual(samples(4));
    expect(samples(4)).not.toEqual(samples(5));
  });

  it('stays in [-1, 1]', () => {
    for (const value of samples(9)) {
      expect(Math.abs(value)).toBeLessThanOrEqual(1);
    }
  });

  it('is zero at lattice points', () => {
    const noise = createPerlin2D(createRng(1));
    expect(noise(3, 7)).toBeCloseTo(0, 10);
  });

  it('is continuous', () => {
    const noise = createPerlin2D(createRng(2));
    for (let i = 0; i < 500; i += 1) {
      const x = i * 0.31 + 0.1;
      const y = i * 0.17 + 0.2;
      expect(Math.abs(noise(x, y) - noise(x + 0.01, y))).toBeLessThan(0.05);
    }
  });
});

describe('fractalNoise2D', () => {
  it('stays in [-1, 1] and is deterministic', () => {
    const noise = createPerlin2D(createRng(3));
    const options = { octaves: 4, persistence: 0.5, lacunarity: 2 };
    for (let i = 0; i < 1000; i += 1) {
      const value = fractalNoise2D(noise, i * 0.05 + 0.3, i * 0.02 + 0.7, options);
      expect(Math.abs(value)).toBeLessThanOrEqual(1);
      expect(fractalNoise2D(noise, i * 0.05 + 0.3, i * 0.02 + 0.7, options)).toBe(value);
    }
  });
});
