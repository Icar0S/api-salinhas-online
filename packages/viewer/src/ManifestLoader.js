// Carrega o manifesto e resolve assetRef -> URL absoluta. Nada de caminho
// hardcoded: tudo vem do map.json (VIEWER.md).
export async function loadManifest(manifestUrl) {
  const res = await fetch(manifestUrl);
  if (!res.ok) throw new Error(`Falha ao buscar manifesto: ${res.status} ${manifestUrl}`);
  const manifest = await res.json();

  // Os assets sempre vivem em /maps/:id/:mapVersion/, endereco imutavel — mesmo
  // que o manifesto tenha sido buscado via o alias de "ultima versao"
  // (/maps/:id, sem versao na URL). Resolver relativo a manifestUrl quebraria
  // nesse caso, porque essa URL nao contem o segmento de versao para o
  // navegador herdar. Reconstruimos a base a partir do proprio conteudo do
  // manifesto (id + mapVersion), nao da URL que foi buscada.
  const apiOrigin = new URL(manifestUrl, window.location.href).origin;
  const base = new URL(`/maps/${manifest.id}/${manifest.mapVersion}/`, apiOrigin);
  const byId = new Map(manifest.assets.map((a) => [a.id, a]));

  function resolveAsset(assetId) {
    const asset = byId.get(assetId);
    if (!asset) throw new Error(`Asset '${assetId}' nao existe no manifesto`);
    return new URL(asset.path, base).toString();
  }

  const totalBytes = manifest.assets.reduce((sum, a) => sum + a.bytes, 0);

  return { manifest, resolveAsset, totalBytes, byId };
}
