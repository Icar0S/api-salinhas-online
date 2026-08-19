import * as THREE from "three";

// Reimplementacao da tecnica do my-room-in-3d (nao o codigo — UNLICENSED, ver
// docs/VIEWER.md): mix(day, night) mais blend aditivo por canal do lightmap
// para cada fonte nomeada. O shader e montado a partir de lighting.static.sources
// do manifesto — nenhuma fonte fica hardcoded aqui.
export function loadTexture(loader, url, { srgb } = {}) {
  const texture = loader.load(url);
  texture.flipY = false; // gotcha documentado: bake pensado em UV com origem top-left
  if (srgb) texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createBakedMaterial({ dayTexture, nightTexture, lightMapTexture, sources }) {
  const uniforms = {
    uDayTex: { value: dayTexture },
    uNightTex: { value: nightTexture },
    uLightMap: { value: lightMapTexture },
    uNightMix: { value: 0.0 },
  };

  sources.forEach((source, i) => {
    uniforms[`uSourceColor${i}`] = { value: new THREE.Color(...source.color) };
    uniforms[`uSourceIntensity${i}`] = { value: source.intensity };
  });

  const sourceContribution = sources
    .map((source, i) => `lampContribution += uLightMapTexel.${source.channel} * uSourceColor${i} * uSourceIntensity${i};`)
    .join("\n    ");

  const sourceUniformDecls = sources
    .map((_, i) => `uniform vec3 uSourceColor${i};\nuniform float uSourceIntensity${i};`)
    .join("\n");

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uDayTex;
      uniform sampler2D uNightTex;
      uniform sampler2D uLightMap;
      uniform float uNightMix;
      ${sourceUniformDecls}
      varying vec2 vUv;
      void main() {
        vec3 base = mix(texture2D(uDayTex, vUv).rgb, texture2D(uNightTex, vUv).rgb, uNightMix);
        vec3 uLightMapTexel = texture2D(uLightMap, vUv).rgb;
        vec3 lampContribution = vec3(0.0);
        ${sourceContribution}
        gl_FragColor = vec4(base + lampContribution, 1.0);
      }
    `,
    side: THREE.DoubleSide, // fixture sem UV/winding cuidadoso por face — ver docs/PIPELINE.md
  });

  return material;
}
