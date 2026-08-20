// Demo permanente (nao descartavel) do teste de qualidade visual — ver
// content-src/quality-test-room/README.md para o que isto e e o que falta
// pra virar parte do formato de mapa oficial.
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const container = document.getElementById("app");

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a1a1a);

const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.05, 200);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);

new GLTFLoader().load("./assets/quality-test-room.glb", (gltf) => {
  // A luz ja esta assada em vertex color (Cycles, ver README) — nenhuma
  // luz viva no viewer, so o material le a cor por vertice diretamente.
  gltf.scene.traverse((o) => {
    if (o.isMesh && o.geometry.attributes.color) {
      o.material = new THREE.MeshBasicMaterial({ vertexColors: true });
    }
  });

  const ceiling = gltf.scene.getObjectByName("ceiling");
  if (ceiling) ceiling.visible = false; // senao a vista de cima nao mostra nada

  scene.add(gltf.scene);

  const box = new THREE.Box3().setFromObject(gltf.scene);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());

  // Camera isometrica de cima, no mesmo estilo do salinhaonline.com.br
  // hoje (nao o angulo "dollhouse" de fora usado so pra tirar a foto de
  // referencia durante o desenvolvimento).
  camera.position.set(center.x + size.y * 0.3, size.y * 2.7, center.z + size.y * 0.3);
  controls.target.set(center.x, 0, center.z);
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
