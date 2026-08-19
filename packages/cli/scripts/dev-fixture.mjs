#!/usr/bin/env node
/**
 * Gera um mapa de conteudo real (GLB + texturas + probes + map.json) SEM Blender.
 *
 * Isto NAO e o map-build real (docs/PIPELINE.md) — o bake de verdade precisa do Cycles
 * rodando dentro do Blender via bpy. Este script existe so para ter algo navegavel na
 * Fatia 1 (PLAN.md) enquanto nao ha um ambiente com Blender disponivel: a geometria da
 * sala e feita a mao (uma caixa) e os coeficientes de SH sao calculados analiticamente
 * (harmonicos esfericos reais L2 avaliados na direcao da luz + um termo ambiente
 * uniforme), nao renderizados. O formato do manifesto e o layout binario dos probes sao
 * os mesmos que o pipeline real vai produzir, entao API e viewer que funcionam aqui
 * funcionam contra conteudo assado de verdade sem mudar nada.
 */

import { PNG } from "pngjs";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, "..", "..", "..");
const outDir = join(repoRoot, "content", "office-cubebox", "0.1.0");

rmSync(outDir, { recursive: true, force: true });
mkdirSync(join(outDir, "probes"), { recursive: true });

// ---------------------------------------------------------------------------
// Geometria: sala cubica vista de dentro (6 quads), sem janela recortada —
// simplificacao deliberada, ver docs/PIPELINE.md para o que o pipeline real faz.
// ---------------------------------------------------------------------------

const bounds = { minX: -2.5, maxX: 2.5, minY: 0, maxY: 2.4, minZ: -2.5, maxZ: 2.5 };

function buildRoomGeometry() {
  const { minX, maxX, minY, maxY, minZ, maxZ } = bounds;
  const faces = [
    { corners: [[minX, minY, minZ], [maxX, minY, minZ], [maxX, minY, maxZ], [minX, minY, maxZ]], normal: [0, 1, 0] },   // piso
    { corners: [[minX, maxY, minZ], [minX, maxY, maxZ], [maxX, maxY, maxZ], [maxX, maxY, minZ]], normal: [0, -1, 0] },  // teto
    { corners: [[minX, minY, minZ], [minX, minY, maxZ], [minX, maxY, maxZ], [minX, maxY, minZ]], normal: [1, 0, 0] },   // parede -X
    { corners: [[maxX, minY, maxZ], [maxX, minY, minZ], [maxX, maxY, minZ], [maxX, maxY, maxZ]], normal: [-1, 0, 0] },  // parede +X
    { corners: [[maxX, minY, minZ], [minX, minY, minZ], [minX, maxY, minZ], [maxX, maxY, minZ]], normal: [0, 0, 1] },   // parede -Z
    { corners: [[minX, minY, maxZ], [maxX, minY, maxZ], [maxX, maxY, maxZ], [minX, maxY, maxZ]], normal: [0, 0, -1] },  // parede +Z
  ];
  const uvQuad = [[0, 0], [1, 0], [1, 1], [0, 1]];
  const positions = [], normals = [], uvs = [], indices = [];
  faces.forEach((face, fi) => {
    const base = fi * 4;
    face.corners.forEach((c, ci) => {
      positions.push(...c);
      normals.push(...face.normal);
      uvs.push(...uvQuad[ci]);
    });
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });
  return { positions, normals, uvs, indices };
}

function pad4(buf, fill = 0) {
  const rem = buf.length % 4;
  return rem === 0 ? buf : Buffer.concat([buf, Buffer.alloc(4 - rem, fill)]);
}

function packGLB({ positions, normals, uvs, indices }) {
  const posBuf = Buffer.from(new Float32Array(positions).buffer);
  const normBuf = Buffer.from(new Float32Array(normals).buffer);
  const uvBuf = Buffer.from(new Float32Array(uvs).buffer);
  const idxBuf = Buffer.from(new Uint16Array(indices).buffer);

  const posPadded = pad4(posBuf), normPadded = pad4(normBuf), uvPadded = pad4(uvBuf), idxPadded = pad4(idxBuf);
  const bin = Buffer.concat([posPadded, normPadded, uvPadded, idxPadded]);

  let offset = 0;
  const views = [posPadded, normPadded, uvPadded, idxPadded].map((padded, i) => {
    const realLength = [posBuf, normBuf, uvBuf, idxBuf][i].length;
    const view = { byteOffset: offset, byteLength: realLength };
    offset += padded.length;
    return view;
  });

  const xs = positions.filter((_, i) => i % 3 === 0);
  const ys = positions.filter((_, i) => i % 3 === 1);
  const zs = positions.filter((_, i) => i % 3 === 2);

  const gltf = {
    asset: { version: "2.0", generator: "map-registry-dev-fixture" },
    buffers: [{ byteLength: bin.length }],
    bufferViews: [
      { buffer: 0, byteOffset: views[0].byteOffset, byteLength: views[0].byteLength, target: 34962 },
      { buffer: 0, byteOffset: views[1].byteOffset, byteLength: views[1].byteLength, target: 34962 },
      { buffer: 0, byteOffset: views[2].byteOffset, byteLength: views[2].byteLength, target: 34962 },
      { buffer: 0, byteOffset: views[3].byteOffset, byteLength: views[3].byteLength, target: 34963 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: positions.length / 3, type: "VEC3", min: [Math.min(...xs), Math.min(...ys), Math.min(...zs)], max: [Math.max(...xs), Math.max(...ys), Math.max(...zs)] },
      { bufferView: 1, componentType: 5126, count: normals.length / 3, type: "VEC3" },
      { bufferView: 2, componentType: 5126, count: uvs.length / 2, type: "VEC2" },
      { bufferView: 3, componentType: 5123, count: indices.length, type: "SCALAR" },
    ],
    meshes: [{ name: "room", primitives: [{ attributes: { POSITION: 0, NORMAL: 1, TEXCOORD_0: 2 }, indices: 3, mode: 4 }] }],
    nodes: [{ mesh: 0, name: "room" }],
    scenes: [{ nodes: [0] }],
    scene: 0,
  };

  const jsonPadded = pad4(Buffer.from(JSON.stringify(gltf)), 0x20);
  const binPadded = pad4(bin);
  const totalLength = 12 + 8 + jsonPadded.length + 8 + binPadded.length;

  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(totalLength, 8);

  const jsonChunkHeader = Buffer.alloc(8);
  jsonChunkHeader.writeUInt32LE(jsonPadded.length, 0);
  jsonChunkHeader.writeUInt32LE(0x4e4f534a, 4);

  const binChunkHeader = Buffer.alloc(8);
  binChunkHeader.writeUInt32LE(binPadded.length, 0);
  binChunkHeader.writeUInt32LE(0x004e4942, 4);

  return Buffer.concat([header, jsonChunkHeader, jsonPadded, binChunkHeader, binPadded]);
}

// ---------------------------------------------------------------------------
// Texturas: gradiente simples via pngjs (sem dependencia nativa). WebP fica
// para o map-build real (docs/FORMAT.md); aqui e PNG puro, valor legal no
// schema (asset.format inclui "png").
// ---------------------------------------------------------------------------

function writePNG(path, width, height, pixelFn) {
  const png = new PNG({ width, height });
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (width * y + x) << 2;
      const [r, g, b, a] = pixelFn(x / width, y / height);
      png.data[idx] = r; png.data[idx + 1] = g; png.data[idx + 2] = b; png.data[idx + 3] = a;
    }
  }
  const buf = PNG.sync.write(png);
  writeFileSync(path, buf);
  return buf;
}

function lerp(a, b, t) { return a + (b - a) * t; }

// Gradiente simples, sem "glow" — a mesma textura e aplicada nas 6 faces da
// caixa (sem atlas de UV por face, ver docs/PIPELINE.md), entao qualquer
// destaque de brilho apareceria repetido em teto/parede/chao por igual e leria
// como artefato, nao como janela. O efeito de luz vem do lightmap (canal R),
// nao da textura assada.
function bakedGradient([topColor, bottomColor]) {
  return (u, v) => {
    const t = v;
    const r = lerp(topColor[0], bottomColor[0], t);
    const g = lerp(topColor[1], bottomColor[1], t);
    const b = lerp(topColor[2], bottomColor[2], t);
    return [clamp255(r), clamp255(g), clamp255(b), 255];
  };
}

function clamp255(v) { return Math.max(0, Math.min(255, Math.round(v))); }

const dayBuf = writePNG(join(outDir, "room-day.png"), 256, 256, bakedGradient([[235, 225, 205], [120, 118, 122]]));
const nightBuf = writePNG(join(outDir, "room-night.png"), 256, 256, bakedGradient([[70, 78, 100], [18, 18, 24]]));
const thumbBuf = writePNG(join(outDir, "thumb.png"), 96, 96, bakedGradient([[235, 225, 205], [120, 118, 122]]));

const lightmapBuf = writePNG(join(outDir, "lightmap.png"), 256, 256, (u, v) => {
  const d = Math.hypot(u - 0.5, v - 0.15) * 2.2;
  const r = clamp255(255 * Math.max(0, 1 - d));
  return [r, 0, 0, 255];
});

// ---------------------------------------------------------------------------
// Probes: grade regular dentro dos limites navegaveis, coeficientes SH L2
// calculados analiticamente (nao renderizados) — ver docs/PIPELINE.md para
// o que muda quando isto vira bake de verdade no Cycles.
// ---------------------------------------------------------------------------

const Y00 = 0.282095;
function shBasis([x, y, z]) {
  return [
    Y00,
    0.488603 * y,
    0.488603 * z,
    0.488603 * x,
    1.092548 * x * y,
    1.092548 * y * z,
    0.315392 * (3 * z * z - 1),
    1.092548 * x * z,
    0.546274 * (x * x - y * y),
  ];
}
function normalize([x, y, z]) {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
}

const ceilingLamp = { id: "ceiling-lamp", channel: "r", color: [1.0, 0.92, 0.78], intensity: 1.4, position: [0, 2.3, 0], radius: 3.0 };
const ambient = { day: [0.42, 0.44, 0.48], night: [0.06, 0.07, 0.11] };

const probeGridX = [-1.8, 0, 1.8];
const probeGridY = [0.5, 1.8];
const probeGridZ = [-1.8, 0, 1.8];
const probePositions = [];
for (const y of probeGridY) for (const x of probeGridX) for (const z of probeGridZ) probePositions.push([x, y, z]);

function bakeVariant(ambientColor) {
  // layout por probe: 27 floats base (channel-major R9,G9,B9) + 27 floats por fonte (mesma ordem)
  const floatsPerProbe = 27 * (1 + 1); // 1 fonte nomeada (ceiling-lamp)
  const out = new Float32Array(probePositions.length * floatsPerProbe);
  probePositions.forEach((p, i) => {
    const base = i * floatsPerProbe;
    const baseCoeffs = [
      ...Array(9).fill(0).map((_, k) => (k === 0 ? ambientColor[0] / Y00 : 0)),
      ...Array(9).fill(0).map((_, k) => (k === 0 ? ambientColor[1] / Y00 : 0)),
      ...Array(9).fill(0).map((_, k) => (k === 0 ? ambientColor[2] / Y00 : 0)),
    ];
    out.set(baseCoeffs, base);

    const toLight = [ceilingLamp.position[0] - p[0], ceilingLamp.position[1] - p[1], ceilingLamp.position[2] - p[2]];
    const dist = Math.max(0.3, Math.hypot(...toLight));
    const falloff = 1 / (1 + dist * dist);
    const dir = normalize(toLight);
    const basis = shBasis(dir).map((c) => c * falloff); // emissao branca unitaria — cor/intensidade aplicadas em runtime
    out.set([...basis, ...basis, ...basis], base + 27);
  });
  return out;
}

const dayCoeffs = bakeVariant(ambient.day);
const nightCoeffs = bakeVariant(ambient.night);
const positionsBin = Buffer.from(new Float32Array(probePositions.flat()).buffer);
const dayCoeffsBin = Buffer.from(dayCoeffs.buffer);
const nightCoeffsBin = Buffer.from(nightCoeffs.buffer);

writeFileSync(join(outDir, "probes", "positions.bin"), positionsBin);
writeFileSync(join(outDir, "probes", "coeffs-day.bin"), dayCoeffsBin);
writeFileSync(join(outDir, "probes", "coeffs-night.bin"), nightCoeffsBin);

// maxSampleDistance real: amostra o poligono navegavel numa grade e mede a
// maior distancia minima ate um probe — o mesmo calculo que map-build faria.
function maxSampleDistance() {
  const step = 0.25;
  let worst = 0;
  for (let x = bounds.minX + 0.2; x <= bounds.maxX - 0.2; x += step) {
    for (let z = bounds.minZ + 0.2; z <= bounds.maxZ - 0.2; z += step) {
      const sample = [x, 1.2, z];
      let nearest = Infinity;
      for (const p of probePositions) {
        const d = Math.hypot(sample[0] - p[0], sample[1] - p[1], sample[2] - p[2]);
        if (d < nearest) nearest = d;
      }
      if (nearest > worst) worst = nearest;
    }
  }
  return Number(worst.toFixed(3));
}

// ---------------------------------------------------------------------------
// GLB da sala + hashing + manifesto final
// ---------------------------------------------------------------------------

const roomBuf = packGLB(buildRoomGeometry());
writeFileSync(join(outDir, "room.glb"), roomBuf);

function sha256(buf) { return createHash("sha256").update(buf).digest("hex"); }

const assets = [
  { id: "room", path: "room.glb", type: "model", format: "glb", buf: roomBuf },
  { id: "room-day", path: "room-day.png", type: "texture-baked", format: "png", buf: dayBuf },
  { id: "room-night", path: "room-night.png", type: "texture-baked", format: "png", buf: nightBuf },
  { id: "lightmap", path: "lightmap.png", type: "texture-lightmap", format: "png", buf: lightmapBuf },
  { id: "thumb", path: "thumb.png", type: "texture-generic", format: "png", buf: thumbBuf },
  { id: "probe-positions", path: "probes/positions.bin", type: "probe-positions", format: "bin", buf: positionsBin },
  { id: "probe-coeffs-day", path: "probes/coeffs-day.bin", type: "probe-coefficients", format: "bin", buf: dayCoeffsBin },
  { id: "probe-coeffs-night", path: "probes/coeffs-night.bin", type: "probe-coefficients", format: "bin", buf: nightCoeffsBin },
].map(({ buf, ...a }) => ({ ...a, bytes: buf.length, hash: sha256(buf) }));

const triangles = buildRoomGeometry().indices.length / 3;
const probeDataBytes = positionsBin.length + dayCoeffsBin.length + nightCoeffsBin.length;
const textureMemoryBytes = 256 * 256 * 4 * 3 + 96 * 96 * 4; // day+night+lightmap descomprimidas + thumb

const manifest = {
  schemaVersion: "1.0.0",
  mapVersion: "0.1.0",
  id: "office-cubebox",
  name: "Escritorio - Cubo de teste",
  description:
    "Fatia 1 do PLAN.md: sala cubica gerada sem Blender (geometria a mao, SH calculado analiticamente, nao renderizado). Ver packages/cli/scripts/dev-fixture.mjs.",
  tags: ["office", "prototype", "dev-fixture"],
  author: { name: "Icaro Santos" },
  license: { type: "CC0-1.0", attribution: "Conteudo sintetico gerado por script, sem autoria artistica." },
  thumbnail: "thumb",
  assets,
  lighting: {
    static: {
      variants: [
        { id: "day", bakedTexture: "room-day" },
        { id: "night", bakedTexture: "room-night" },
      ],
      lightmap: "lightmap",
      sources: [{ id: ceilingLamp.id, channel: ceilingLamp.channel, color: ceilingLamp.color, intensity: ceilingLamp.intensity, position: ceilingLamp.position, radius: ceilingLamp.radius }],
    },
    probes: {
      format: "sh-l2",
      count: probePositions.length,
      bounds: { min: [bounds.minX, bounds.minY, bounds.minZ], max: [bounds.maxX, bounds.maxY, bounds.maxZ] },
      maxSampleDistance: maxSampleDistance(),
      positions: "probe-positions",
      sourceOrder: [ceilingLamp.id],
      variants: [
        { variantId: "day", coefficients: "probe-coeffs-day" },
        { variantId: "night", coefficients: "probe-coeffs-night" },
      ],
    },
  },
  spawnPoints: [{ id: "main-entrance", position: [0, 0, 2.2], rotationY: Math.PI, group: "default", weight: 1 }],
  collision: {
    asset: "room",
    navPolygons: [
      {
        points: [[bounds.minX + 0.2, bounds.minZ + 0.2], [bounds.maxX - 0.2, bounds.minZ + 0.2], [bounds.maxX - 0.2, bounds.maxZ - 0.2], [bounds.minX + 0.2, bounds.maxZ - 0.2]],
        floorY: bounds.minY,
        ceilingY: bounds.maxY,
      },
    ],
  },
  zones: [{ id: "room-ambient", type: "proximity-audio", shape: "sphere", center: [0, 1.0, 0], radius: 4.0, falloff: "linear" }],
  budget: {
    triangles,
    drawCalls: 1,
    textureMemoryBytes,
    probeCount: probePositions.length,
    probeDataBytes,
  },
};

writeFileSync(join(outDir, "map.json"), JSON.stringify(manifest, null, 2));

console.log(`Fixture gerada em ${outDir}`);
console.log(`  ${assets.length} assets, ${triangles} triangulos, ${probePositions.length} probes, maxSampleDistance=${manifest.lighting.probes.maxSampleDistance}`);
