// Preview generico de qualquer GLB em packages/viewer/demo/assets/ — pra
// checar como um asset novo de content-src fica renderizado no navegador
// sem precisar escrever uma pagina de demo dedicada pra ele. Nao faz parte
// do renderizador de referencia (isso e packages/viewer/src/) — e uma
// ferramenta de inspecao.
//
// Uso: preview.html?glb=assets/<arquivo>.glb
//   &vc=auto|1|0   modo vertex-color (auto detecta pelo atributo 'color' da geometria)
//   &ceiling=1     mostra objetos chamados "ceiling*" (escondidos por padrao)
//   &mode=top|fit|manual   angulo de camera (default: top, isometrico de cima)
//   &cam=x,y,z&target=x,y,z   so em mode=manual
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";

const hud = document.getElementById("hud");
const container = document.getElementById("app");

const KNOWN_ASSETS = [
  "assets/office.glb",
  "assets/quality-test-room.glb",
  "assets/lowpoly-office.glb",
  "assets/low-poly-office-raw.glb",
];
const examplesHtml = () =>
  "exemplos: " + KNOWN_ASSETS.map((a) => `<a href="preview.html?glb=${a}" style="color:#9cdcfe">${a}</a>`).join(" · ");

const params = new URLSearchParams(location.search);
const glbUrl = params.get("glb") || "assets/office.glb";
const vcMode = params.get("vc") || "auto";
const showCeilings = params.get("ceiling") === "1";
const cameraMode = params.get("mode") || "top";

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x1a1a1a);

const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.05, 1000);
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);

scene.add(new THREE.AmbientLight(0xffffff, 0.9));
const dirLight = new THREE.DirectionalLight(0xffffff, 1.3);
dirLight.position.set(15, 30, 10);
scene.add(dirLight);

const controls = new OrbitControls(camera, renderer.domElement);

function escapeHtml(s) {
  return String(s).replace(/[<>&]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;" })[c]);
}

hud.innerHTML = `carregando <code>${escapeHtml(glbUrl)}</code>…<br>${examplesHtml()}`;

// Confere se o arquivo existe ANTES de passar pro GLTFLoader. O servidor
// de dev do Vite responde 200 OK com o index.html (fallback de SPA) pra
// QUALQUER caminho que nao bate com um arquivo real — entao checar so o
// status HTTP nunca detecta um glb faltando. O content-type sim: um .glb
// de verdade vem como "model/gltf-binary", o fallback vem "text/html".
fetch(glbUrl, { method: "HEAD" })
  .then((res) => {
    const type = res.headers.get("content-type") || "";
    if (!res.ok || type.includes("text/html")) {
      throw new Error(`arquivo nao encontrado: ${glbUrl}`);
    }
    loadModel();
  })
  .catch((err) => {
    hud.innerHTML = `<b>Falha ao carregar ${escapeHtml(glbUrl)}</b><br>${escapeHtml(err.message)}<br><br>${examplesHtml()}`;
  });

function loadModel() {
new GLTFLoader().load(
  glbUrl,
  (gltf) => {
    let vertexColorMeshes = 0;
    let totalMeshes = 0;
    gltf.scene.traverse((o) => {
      if (!o.isMesh) return;
      totalMeshes++;
      const hasColor = !!o.geometry.attributes.color;
      if (hasColor) vertexColorMeshes++;
      const useVc = vcMode === "1" || (vcMode === "auto" && hasColor);
      if (useVc) o.material = new THREE.MeshBasicMaterial({ vertexColors: true });
      if (!showCeilings && o.name.toLowerCase().startsWith("ceiling")) o.visible = false;
    });

    scene.add(gltf.scene);

    const box = new THREE.Box3().setFromObject(gltf.scene);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());

    if (cameraMode === "manual") {
      const camPos = (params.get("cam") || "5,5,5").split(",").map(Number);
      const target = (params.get("target") || "0,0,0").split(",").map(Number);
      camera.position.set(...camPos);
      controls.target.set(...target);
    } else if (cameraMode === "fit") {
      const dist = Math.max(size.x, size.y, size.z) * 1.4;
      camera.position.set(center.x + dist * 0.6, center.y + dist * 0.7, center.z + dist * 0.6);
      controls.target.copy(center);
    } else {
      // top: isometrico de cima, cobrindo o bbox inteiro — bom pra plantas baixas
      const dist = Math.max(size.x, size.z);
      camera.position.set(center.x + dist * 0.15, dist * 0.65, center.z + dist * 0.2);
      controls.target.set(center.x, 0, center.z);
    }
    controls.update();

    hud.innerHTML = [
      `<code>${escapeHtml(glbUrl)}</code>`,
      `${totalMeshes} meshes (${vertexColorMeshes} com vertex color)`,
      `bbox: ${size.x.toFixed(1)} × ${size.y.toFixed(1)} × ${size.z.toFixed(1)}`,
      `Arraste pra orbitar, scroll pra zoom.`,
      `?vc=0 força material original · ?ceiling=1 mostra tetos · ?mode=fit|manual muda câmera`,
      examplesHtml(),
    ].join("<br>");
  },
  undefined,
  (err) => {
    hud.innerHTML = `<b>Falha ao carregar ${glbUrl}</b><br>${err.message || err}<br><br>${examplesHtml()}`;
  }
);
}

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
