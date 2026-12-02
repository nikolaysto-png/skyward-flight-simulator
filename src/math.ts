import { Vector3 } from 'three';

export const DEG = Math.PI / 180;
export const KNOT = 0.514444;
export const FT = 0.3048;
export const NM = 1852;
export const G = 9.80665;
export const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (lo: number, hi: number, x: number) => {
  const t = clamp((x - lo) / (hi - lo), 0, 1);
  return t * t * (3 - 2 * t);
};
export const lag = (a: number, b: number, dt: number, tau: number) => mix(a, b, 1 - Math.exp(-dt / tau));
export const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
export const heading = (v: Vector3) => (Math.atan2(v.x, -v.z) + 2 * Math.PI) % (2 * Math.PI);
export const direction = (angle: number) => new Vector3(Math.sin(angle), 0, -Math.cos(angle));
export const headingText = (a: number) => String(Math.round((a / DEG + 360) % 360) % 360).padStart(3, '0') + '°';
export const signed = (x: number, places = 0) => (x > 0 ? '+' : '') + x.toFixed(places);
export const density = (alt: number) => 1.225 * Math.exp(-Math.max(0, alt) / 9250);
export const soundSpeed = (alt: number) => 20.05 * Math.sqrt(Math.max(216.65, 288.15 - .0065 * Math.max(0, alt)));
export const UP = new Vector3(0, 1, 0);
export const FORWARD = new Vector3(0, 0, -1);
