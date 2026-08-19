// Harmonicos esfericos reais, ordem L2 (9 funcoes de base). Mesma formula usada
// no gerador de fixture (packages/cli/scripts/dev-fixture.mjs) e no shader GLSL
// de DynamicLitMaterial.js — os tres precisam concordar bit a bit na convencao.
export const SH_BASIS_COUNT = 9;

export function shBasis(x, y, z, out = new Float64Array(9)) {
  out[0] = 0.282095;
  out[1] = 0.488603 * y;
  out[2] = 0.488603 * z;
  out[3] = 0.488603 * x;
  out[4] = 1.092548 * x * y;
  out[5] = 1.092548 * y * z;
  out[6] = 0.315392 * (3 * z * z - 1);
  out[7] = 1.092548 * x * z;
  out[8] = 0.546274 * (x * x - y * y);
  return out;
}
