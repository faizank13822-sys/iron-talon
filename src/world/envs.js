import { V3, DEG, dirFrom } from '../core/math.js';

const sun = (az, el) => dirFrom(az * DEG, el * DEG, new V3()).normalize();

/** Time of day and weather. Colours are linear-ish hex values used by every shader. */
export const ENVS = {
  dawn: { name: 'Dawn', sun: sun(62, 11), sunCol: [1.0, 0.72, 0.46], sunI: 3.1, zenith: 0x4a6f9c, horizon: 0xe9b98c, haze: 0xffc78e, ground: 0x4c5d6b, amb: 1.30, ambCol: 0x8fa6c4, fog: 0.000105, water: 0x123a4c, cover: 0.42, cloudCol: 0xffe3c6, cloudDark: 0x8d8ea6, exposure: 1.02, cloudAlt: 820, cloudN: 46 },
  sunset: { name: 'Sunset', sun: sun(-78, 8), sunCol: [1.0, 0.56, 0.28], sunI: 3.3, zenith: 0x40538a, horizon: 0xf0935a, haze: 0xff9d52, ground: 0x4b4650, amb: 1.19, ambCol: 0x8b8cb4, fog: 0.000115, water: 0x15303f, cover: 0.5, cloudCol: 0xffc894, cloudDark: 0x75648a, exposure: 1.2, cloudAlt: 900, cloudN: 48 },
  noon: { name: 'Clear day', sun: sun(140, 47), sunCol: [1.0, 0.95, 0.84], sunI: 3.3, zenith: 0x2f6aa8, horizon: 0xbcd3dd, haze: 0xe6e4d4, ground: 0x5a6e78, amb: 1.52, ambCol: 0x9dbbd6, fog: 0.00008, water: 0x0f4355, cover: 0.45, cloudCol: 0xffffff, cloudDark: 0x92a4b8, exposure: 0.96, cloudAlt: 950, cloudN: 50 },
  alpine: { name: 'Mountain light', sun: sun(115, 31), sunCol: [1.0, 0.9, 0.74], sunI: 3.4, zenith: 0x35679c, horizon: 0xc6d4d8, haze: 0xf0e2c4, ground: 0x66727a, amb: 1.38, ambCol: 0xa2b8d2, fog: 0.00011, water: 0x14404c, cover: 0.5, cloudCol: 0xfffaf0, cloudDark: 0x8f9db2, exposure: 0.96, cloudAlt: 1120, cloudN: 40 },
  coast: { name: 'Late afternoon', sun: sun(-104, 24), sunCol: [1.0, 0.82, 0.58], sunI: 3.3, zenith: 0x3b6b9e, horizon: 0xdcc9a8, haze: 0xffdca4, ground: 0x5c6468, amb: 1.38, ambCol: 0x9ab0cc, fog: 0.0001, water: 0x12404e, cover: 0.55, cloudCol: 0xfff0d8, cloudDark: 0x8c93a8, exposure: 0.98, cloudAlt: 980, cloudN: 54 },
  night: { name: 'Night rain', sun: sun(35, 38), sunCol: [0.42, 0.55, 0.85], sunI: 1.25, zenith: 0x0a1222, horizon: 0x243550, haze: 0x3d5270, ground: 0x0c1218, amb: 0.62, ambCol: 0x4a6288, fog: 0.00021, water: 0x050d14, cover: 0.85, cloudCol: 0x4d5d78, cloudDark: 0x182033, exposure: 1.62, cloudAlt: 640, cloudN: 60, night: true, rain: 1, sunBlind: false, sight: 2600, stars: 0.25 },
  storm: { name: 'Storm light', sun: sun(-35, 21), sunCol: [1.0, 0.86, 0.66], sunI: 2.5, zenith: 0x35475a, horizon: 0xa9aea6, haze: 0xe8d6ac, ground: 0x3f4a50, amb: 1.38, ambCol: 0x8699ac, fog: 0.000135, water: 0x10313a, cover: 0.75, cloudCol: 0xdcdcd4, cloudDark: 0x59646f, exposure: 1.02, cloudAlt: 780, cloudN: 66, chop: 1.5, rain: 0.25 },
  high: { name: 'Above the clouds', sun: sun(-52, 17), sunCol: [1.0, 0.76, 0.5], sunI: 3.5, zenith: 0x24508c, horizon: 0xe6b88e, haze: 0xffc588, ground: 0x59626f, amb: 1.42, ambCol: 0x93a7cc, fog: 0.00009, water: 0x143a4a, cover: 0.8, cloudCol: 0xffe6cc, cloudDark: 0x7d85a6, exposure: 1.0, cloudAlt: 560, cloudN: 84 },
};
