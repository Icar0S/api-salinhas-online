import { createMapViewer } from "../src/index.js";

const API_BASE = import.meta.env.VITE_API_BASE ?? "http://localhost:4000";
const MAP_ID = import.meta.env.VITE_MAP_ID ?? "office-cubebox";

const boot = document.getElementById("boot");
const app = document.getElementById("app");

async function main() {
  const manifestUrl = `${API_BASE}/maps/${MAP_ID}`;

  await createMapViewer({
    container: app,
    manifestUrl,
    onProgress(loaded, total) {
      const pct = total ? Math.round((loaded / total) * 100) : 0;
      boot.textContent = `carregando… ${pct}% (${loaded}/${total} bytes)`;
    },
  });

  boot.remove();
}

main().catch((err) => {
  boot.textContent = `Falha ao carregar o mapa: ${err.message}`;
  console.error(err);
});
