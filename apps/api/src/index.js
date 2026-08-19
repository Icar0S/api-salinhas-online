import express from "express";
import cors from "cors";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve, relative } from "node:path";
import { fileURLToPath } from "node:url";

const here = fileURLToPath(new URL(".", import.meta.url));
const CONTENT_DIR = resolve(process.env.MAP_REGISTRY_CONTENT_DIR || join(here, "..", "..", "..", "content"));
const PORT = Number(process.env.PORT || 4000);

// docs/API.md pede allowlist explicita. Sem ALLOWED_ORIGINS definido, liberamos
// tudo — aceitavel para rodar local, nao para producao (avisado no boot abaixo).
const allowedOrigins = process.env.ALLOWED_ORIGINS ? process.env.ALLOWED_ORIGINS.split(",").map((s) => s.trim()) : null;

const app = express();
app.use(
  cors({
    origin: allowedOrigins ?? true,
  })
);

function compareSemver(a, b) {
  const pa = a.split(".").map(Number);
  const pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] - pb[i];
  }
  return 0;
}

function listMapIds() {
  if (!existsSync(CONTENT_DIR)) return [];
  return readdirSync(CONTENT_DIR).filter((name) => statSync(join(CONTENT_DIR, name)).isDirectory());
}

function listVersions(id) {
  const mapDir = join(CONTENT_DIR, id);
  if (!existsSync(mapDir)) return [];
  return readdirSync(mapDir)
    .filter((name) => existsSync(join(mapDir, name, "map.json")))
    .sort(compareSemver);
}

function latestVersion(id) {
  const versions = listVersions(id);
  return versions.length ? versions[versions.length - 1] : null;
}

function readManifest(id, version) {
  const path = join(CONTENT_DIR, id, version, "map.json");
  if (!existsSync(path)) return null;
  return JSON.parse(readFileSync(path, "utf8"));
}

app.get("/health", (_req, res) => {
  res.json({ status: "ok" });
});

app.get("/maps", (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
  const tag = req.query.tag;

  let entries = listMapIds()
    .map((id) => {
      const version = latestVersion(id);
      if (!version) return null;
      const manifest = readManifest(id, version);
      return {
        id: manifest.id,
        name: manifest.name,
        description: manifest.description,
        tags: manifest.tags ?? [],
        mapVersion: manifest.mapVersion,
        thumbnail: `${req.protocol}://${req.get("host")}/maps/${id}/${version}/${manifest.assets.find((a) => a.id === manifest.thumbnail)?.path ?? ""}`,
      };
    })
    .filter(Boolean);

  if (tag) entries = entries.filter((m) => m.tags.includes(tag));

  const total = entries.length;
  const start = (page - 1) * limit;
  const items = entries.slice(start, start + limit);

  res.json({ items, page, limit, total });
});

app.get("/maps/:id", (req, res) => {
  const version = latestVersion(req.params.id);
  if (!version) return res.status(404).json({ error: "map not found" });
  const manifest = readManifest(req.params.id, version);
  res.set("Cache-Control", "public, max-age=60");
  res.set("ETag", `"${manifest.mapVersion}"`);
  res.json(manifest);
});

app.get("/maps/:id/:version", (req, res) => {
  const manifest = readManifest(req.params.id, req.params.version);
  if (!manifest) return res.status(404).json({ error: "version not found" });
  res.set("Cache-Control", "public, max-age=31536000, immutable");
  res.set("ETag", `"${req.params.id}-${req.params.version}"`);
  res.json(manifest);
});

// Assets da versao: /maps/:id/:version/<caminho relativo do asset>
app.get("/maps/:id/:version/*", (req, res) => {
  const { id, version } = req.params;
  const versionDir = resolve(join(CONTENT_DIR, id, version));
  if (!existsSync(join(versionDir, "map.json"))) return res.status(404).json({ error: "version not found" });

  const assetRelPath = req.params[0];
  const assetPath = resolve(join(versionDir, assetRelPath));

  // impede path traversal (../../etc) para fora do diretorio da versao
  if (relative(versionDir, assetPath).startsWith("..")) return res.status(400).json({ error: "invalid asset path" });
  if (!existsSync(assetPath)) return res.status(404).json({ error: "asset not found" });

  res.set("Cache-Control", "public, max-age=31536000, immutable");
  res.sendFile(assetPath);
});

app.listen(PORT, () => {
  console.log(`Map Registry API em http://localhost:${PORT}`);
  console.log(`Servindo conteudo de ${CONTENT_DIR}`);
  if (!allowedOrigins) {
    console.warn("ALLOWED_ORIGINS nao definido — CORS liberado para qualquer origem. Ver docs/API.md antes de expor isto publicamente.");
  }
});
