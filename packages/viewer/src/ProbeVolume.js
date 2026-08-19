// Le positions.bin + coefficients_<variant>.bin e faz k-NN por distancia
// inversa. Guarda de visibilidade contra colisao e reavaliacao por distancia
// percorrida (VIEWER.md) ficam para quando existir uma malha de colisao real
// para testar contra — nesta fixture a sala e uma caixa convexa vazia, entao
// nao ha parede entre nenhum par (probe, ponto de consulta) que exigiria o guard.
import { fetchTracked } from "./progress.js";

const FLOATS_PER_COEFF_BLOCK = 27; // 9 coeficientes x 3 canais (R,G,B), channel-major

export class ProbeVolume {
  constructor({ positions, sourceOrder, sources, variantCoeffs }) {
    this.count = positions.length / 3;
    this.positions = positions; // Float32Array[count*3]
    this.sourceOrder = sourceOrder; // string[]
    this.sources = sources; // manifesto: [{id,color,intensity,...}]
    this.variantCoeffs = variantCoeffs; // { [variantId]: Float32Array }
    this.blockSize = FLOATS_PER_COEFF_BLOCK * (1 + sourceOrder.length);
  }

  probePosition(i, out) {
    out.set(this.positions.subarray(i * 3, i * 3 + 3));
    return out;
  }

  // k vizinhos mais proximos por distancia 3D, peso por distancia inversa.
  nearest(point, k) {
    const candidates = [];
    for (let i = 0; i < this.count; i++) {
      const dx = point.x - this.positions[i * 3];
      const dy = point.y - this.positions[i * 3 + 1];
      const dz = point.z - this.positions[i * 3 + 2];
      candidates.push({ i, dist: Math.hypot(dx, dy, dz) });
    }
    candidates.sort((a, b) => a.dist - b.dist);
    const top = candidates.slice(0, k);
    const weights = top.map((c) => 1 / (c.dist + 0.05));
    const sum = weights.reduce((a, b) => a + b, 0);
    return top.map((c, idx) => ({ i: c.i, weight: weights[idx] / sum, dist: c.dist }));
  }

  // Combina base + fontes nomeadas (cor/intensidade em runtime) e faz o blend
  // ponderado entre vizinhos — equivalente por linearidade a blendar primeiro
  // e avaliar depois (docs/VIEWER.md).
  sample(point, variantId, { k = 4 } = {}) {
    const coeffs = this.variantCoeffs[variantId];
    if (!coeffs) throw new Error(`Variante '${variantId}' nao carregada`);

    const neighbors = this.nearest(point, Math.min(k, this.count));
    const result = new Float32Array(FLOATS_PER_COEFF_BLOCK);

    for (const { i, weight } of neighbors) {
      const probeOffset = i * this.blockSize;
      for (let c = 0; c < FLOATS_PER_COEFF_BLOCK; c++) {
        result[c] += weight * coeffs[probeOffset + c];
      }
      this.sourceOrder.forEach((sourceId, sIdx) => {
        const source = this.sources.find((s) => s.id === sourceId);
        if (!source) return;
        const blockOffset = probeOffset + FLOATS_PER_COEFF_BLOCK * (1 + sIdx);
        for (let ch = 0; ch < 3; ch++) {
          const colorScale = source.color[ch] * source.intensity;
          for (let b = 0; b < 9; b++) {
            result[ch * 9 + b] += weight * coeffs[blockOffset + ch * 9 + b] * colorScale;
          }
        }
      });
    }

    return result; // 27 floats, channel-major (R0..R8, G0..G8, B0..B8)
  }
}

export async function loadProbeVolume({ manifest, resolveAsset, onBytes }) {
  const probes = manifest.lighting.probes;
  const sources = manifest.lighting.static.sources;

  const positionsBuf = await fetchTracked(resolveAsset(probes.positions), onBytes);
  const positions = new Float32Array(positionsBuf);

  const variantCoeffs = {};
  for (const v of probes.variants) {
    const buf = await fetchTracked(resolveAsset(v.coefficients), onBytes);
    variantCoeffs[v.variantId] = new Float32Array(buf);
  }

  return new ProbeVolume({
    positions,
    sourceOrder: probes.sourceOrder ?? [],
    sources,
    variantCoeffs,
  });
}
