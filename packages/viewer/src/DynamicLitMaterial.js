import * as THREE from "three";

// Injeta avaliacao de SH L2 (9 vec3, 27 floats) num MeshStandardMaterial via
// onBeforeCompile — preserva o pipeline PBR (importa para pintura de veiculo
// no modo garagem, ver docs/VIEWER.md) em vez de um ShaderMaterial do zero.
// THREE.LightProbe e global de cena e nao serve para varios avatares
// independentes (docs/VIEWER.md); por isso cada objeto carrega seus proprios
// uniforms.
//
// vNormal do chunk padrao do three.js esta em espaco de VIEW (normalMatrix e
// a inversa-transposta da modelView) — os coeficientes foram assados em
// espaco de MUNDO, entao precisamos de uma varying propria com a normal em
// mundo para nao rotacionar errado quando a camera se move.
export function applySHLighting(material) {
  const uSH = Array.from({ length: 9 }, () => new THREE.Vector3());

  material.onBeforeCompile = (shader) => {
    shader.uniforms.uSH = { value: uSH };

    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWorldNormalSH;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWorldNormalSH = normalize(mat3(modelMatrix) * normal);");

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
varying vec3 vWorldNormalSH;
uniform vec3 uSH[9];
vec3 evalSH(vec3 n) {
  float x = n.x, y = n.y, z = n.z;
  float b0 = 0.282095;
  float b1 = 0.488603 * y;
  float b2 = 0.488603 * z;
  float b3 = 0.488603 * x;
  float b4 = 1.092548 * x * y;
  float b5 = 1.092548 * y * z;
  float b6 = 0.315392 * (3.0 * z * z - 1.0);
  float b7 = 1.092548 * x * z;
  float b8 = 0.546274 * (x * x - y * y);
  return uSH[0]*b0 + uSH[1]*b1 + uSH[2]*b2 + uSH[3]*b3 + uSH[4]*b4 + uSH[5]*b5 + uSH[6]*b6 + uSH[7]*b7 + uSH[8]*b8;
}`
      )
      .replace(
        "#include <lights_fragment_begin>",
        "#include <lights_fragment_begin>\nirradiance += max(evalSH(normalize(vWorldNormalSH)), vec3(0.0));"
      );

    material.userData.shader = shader;
  };

  material.customProgramCacheKey = () => "sh-lit-v1";

  return {
    material,
    // result: Float32Array(27) channel-major (R0..R8,G0..G8,B0..B8) vindo de ProbeVolume.sample()
    updateSH(result) {
      for (let i = 0; i < 9; i++) {
        uSH[i].set(result[i], result[9 + i], result[18 + i]);
      }
      if (material.userData.shader) {
        material.userData.shader.uniforms.uSH.value = uSH;
      }
    },
  };
}
