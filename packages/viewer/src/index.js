import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

import { loadManifest } from "./ManifestLoader.js";
import { createBakedMaterial } from "./BakedMaterial.js";
import { loadProbeVolume } from "./ProbeVolume.js";
import { applySHLighting } from "./DynamicLitMaterial.js";
import { createDebugOverlay } from "./DebugOverlay.js";
import { fetchTracked, createProgressTracker } from "./progress.js";

/**
 * Biblioteca embutivel (VIEWER.md) — cria um viewer dentro de `container` a
 * partir da URL de um manifesto. Nada de conteudo hardcoded: geometria,
 * texturas, fontes de luz e probes vem todos do map.json.
 *
 * Simplificacoes conhecidas desta primeira fatia (ver PLAN.md):
 *  - camera e orbit, nao primeira/terceira pessoa com colisao real;
 *  - guard de visibilidade do probe sampler nao roda (sala e uma caixa convexa
 *    vazia, entao nao ha parede para vazar luz atraves);
 *  - reavaliacao de SH e por frame, nao por distancia percorrida — a escala
 *    (18 probes, 1 objeto dinamico) nao justifica a otimizacao ainda.
 */
export async function createMapViewer({ container, manifestUrl, onProgress }) {
  const { manifest, resolveAsset, totalBytes } = await loadManifest(manifestUrl);
  const tracker = createProgressTracker(totalBytes, onProgress);

  const width = container.clientWidth || 800;
  const height = container.clientHeight || 600;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b0c10);

  const camera = new THREE.PerspectiveCamera(60, width / height, 0.05, 100);
  // Posicao fixa perto de um canto, olhando na diagonal pro canto oposto —
  // mostra teto, duas paredes e o chao numa unica tomada. Nao deriva do
  // spawn point porque o spawn fica a 0.3m da parede (entrada), perto demais
  // pra um enquadramento que mostre a sala inteira.
  camera.position.set(-1.7, 1.7, -1.7);

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(width, height);
  container.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 1.1, 0);
  controls.maxDistance = 4.5;
  controls.minDistance = 0.5;
  controls.update();

  // --- sala assada -----------------------------------------------------
  const glbBuf = await fetchTracked(resolveAsset("room"), (n) => tracker.add(n));
  const gltf = await new Promise((resolve, reject) => new GLTFLoader().parse(glbBuf, "", resolve, reject));
  const roomMesh = gltf.scene.getObjectByName("room");

  const dayTex = await loadTextureTracked(resolveAsset("room-day"), tracker);
  const nightTex = await loadTextureTracked(resolveAsset("room-night"), tracker);
  const lightMapTex = await loadTextureTracked(resolveAsset("lightmap"), tracker);

  const bakedMaterial = createBakedMaterial({
    dayTexture: dayTex,
    nightTexture: nightTex,
    lightMapTexture: lightMapTex,
    sources: manifest.lighting.static.sources,
  });
  roomMesh.material = bakedMaterial;
  scene.add(gltf.scene);

  // --- probes de SH ------------------------------------------------------
  const probeVolume = await loadProbeVolume({ manifest, resolveAsset, onBytes: (n) => tracker.add(n) });

  // --- objeto dinamico (avatar-placeholder) ------------------------------
  const dynamicMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0.05 });
  const shLighting = applySHLighting(dynamicMaterial);
  const dynamicCube = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), dynamicMaterial);
  dynamicCube.position.set(0, 0.7, 0);
  scene.add(dynamicCube);

  // --- debug overlay -------------------------------------------------
  let activeVariant = "day";
  const debugOverlay = createDebugOverlay({ probeVolume, manifest, variantId: activeVariant });
  scene.add(debugOverlay);

  // --- HUD -----------------------------------------------------------
  const hud = document.createElement("div");
  hud.style.cssText =
    "position:absolute;top:8px;left:8px;font:12px monospace;color:#e6e6e6;background:rgba(0,0,0,0.55);padding:6px 10px;border-radius:4px;pointer-events:none;white-space:pre;";
  container.style.position = container.style.position || "relative";
  container.appendChild(hud);

  window.addEventListener("keydown", (e) => {
    if (e.key === "n") {
      activeVariant = activeVariant === "day" ? "night" : "day";
      bakedMaterial.uniforms.uNightMix.value = activeVariant === "night" ? 1 : 0;
    }
    if (e.key === "p") {
      debugOverlay.visible = !debugOverlay.visible;
    }
  });

  function resize() {
    const w = container.clientWidth || width;
    const h = container.clientHeight || height;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  }
  window.addEventListener("resize", resize);

  const clock = new THREE.Clock();
  let frameCount = 0;
  let fps = 0;
  let fpsAccum = 0;

  function animate() {
    const dt = clock.getDelta();
    const t = clock.getElapsedTime();

    // caminho sintetico so pra provar que a luz muda com a posicao —
    // reamostra SH todo frame (ok nesta escala, ver nota de simplificacao acima)
    dynamicCube.position.set(Math.sin(t * 0.6) * 1.6, 0.7 + Math.sin(t * 1.3) * 0.2, Math.cos(t * 0.6) * 1.6);
    const sh = probeVolume.sample(dynamicCube.position, activeVariant, { k: 4 });
    shLighting.updateSH(sh);

    controls.update();
    renderer.render(scene, camera);

    frameCount++;
    fpsAccum += dt;
    if (fpsAccum >= 0.5) {
      fps = Math.round(frameCount / fpsAccum);
      frameCount = 0;
      fpsAccum = 0;
    }

    hud.textContent = [
      `${manifest.name}`,
      `variante: ${activeVariant} (N alterna)`,
      `probes: ${probeVolume.count} | debug: ${debugOverlay.visible ? "on" : "off"} (P alterna)`,
      `draw calls: ${renderer.info.render.calls} | triangulos: ${renderer.info.render.triangles}`,
      `fps: ${fps}`,
    ].join("\n");

    requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);

  return {
    scene,
    camera,
    renderer,
    manifest,
    dispose() {
      window.removeEventListener("resize", resize);
      renderer.dispose();
      renderer.domElement.remove();
      hud.remove();
    },
  };
}

async function loadTextureTracked(url, tracker) {
  const buf = await fetchTracked(url, (n) => tracker.add(n));
  const objectUrl = URL.createObjectURL(new Blob([buf]));
  return new Promise((resolve, reject) => {
    new THREE.TextureLoader().load(
      objectUrl,
      (texture) => {
        URL.revokeObjectURL(objectUrl);
        texture.flipY = false;
        texture.needsUpdate = true;
        resolve(texture);
      },
      undefined,
      reject
    );
  });
}
