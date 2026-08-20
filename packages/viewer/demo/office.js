// Demo do escritorio de exemplo (17 salas) — mesma tecnica do quality-test.js
// (vertex color assado no Cycles, sem luz viva no viewer), so que numa planta
// baixa completa. Ver content-src/office-demo/README.md.
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const container = document.getElementById("app");

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a1a1a);

const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 500);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.maxPolarAngle = Math.PI * 0.49; // nao deixa a camera ir pra baixo do chao

new GLTFLoader().load("./assets/office.glb", (gltf) => {
  gltf.scene.traverse((o) => {
    if (o.isMesh && o.geometry.attributes.color) {
      o.material = new THREE.MeshBasicMaterial({ vertexColors: true });
    }
    if (o.name.startsWith("ceiling")) o.visible = false; // senao a vista de cima nao mostra nada
  });

  scene.add(gltf.scene);

  const box = new THREE.Box3().setFromObject(gltf.scene);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());

  // Camera isometrica de cima cobrindo a planta baixa inteira.
  const dist = Math.max(size.x, size.z);
  camera.position.set(center.x + dist * 0.1, dist * 0.62, center.z + dist * 0.15);
  controls.target.set(center.x, 0, center.z);
  controls.minDistance = 3;
  controls.maxDistance = dist * 1.5;
  controls.update();
});

window.addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});

function animate() {
  controls.update();
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}
animate();
