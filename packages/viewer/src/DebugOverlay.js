import * as THREE from "three";

// Marcadores de probe coloridos pela irradiancia resultante (economiza horas
// de diagnostico, ver VIEWER.md) mais spawn points. Colisores/zonas ficam
// para quando existir malha de colisao real na fixture.
export function createDebugOverlay({ probeVolume, manifest, variantId }) {
  const group = new THREE.Group();
  group.visible = false;

  const probeGeo = new THREE.SphereGeometry(0.06, 8, 8);
  for (let i = 0; i < probeVolume.count; i++) {
    const pos = probeVolume.probePosition(i, new THREE.Vector3());
    const sh = probeVolume.sample(pos, variantId, { k: 1 });
    // avalia a irradiancia "olhando pra cima" so pra colorir o marcador
    const color = new THREE.Color(
      Math.max(0, sh[0] * 0.282095),
      Math.max(0, sh[9] * 0.282095),
      Math.max(0, sh[18] * 0.282095)
    );
    const mat = new THREE.MeshBasicMaterial({ color });
    const sphere = new THREE.Mesh(probeGeo, mat);
    sphere.position.copy(pos);
    group.add(sphere);
  }

  const spawnGeo = new THREE.ConeGeometry(0.12, 0.3, 12);
  for (const spawn of manifest.spawnPoints) {
    const cone = new THREE.Mesh(spawnGeo, new THREE.MeshBasicMaterial({ color: 0x22cc88, wireframe: true }));
    cone.position.set(spawn.position[0], spawn.position[1] + 0.15, spawn.position[2]);
    group.add(cone);
  }

  return group;
}
