// Progresso real (bytes recebidos via streaming), nao estimado — VIEWER.md
// pede "carregamento progressivo com feedback de progresso real baseado nos
// bytes declarados".
export async function fetchTracked(url, onBytes) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Falha ao buscar ${url}: ${res.status}`);
  if (!res.body) {
    const buf = await res.arrayBuffer();
    onBytes?.(buf.byteLength);
    return buf;
  }
  const reader = res.body.getReader();
  const chunks = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
    onBytes?.(value.length);
  }
  const merged = new Uint8Array(received);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }
  return merged.buffer;
}

export function createProgressTracker(totalBytes, onProgress) {
  let loaded = 0;
  return {
    add(bytes) {
      loaded += bytes;
      onProgress?.(loaded, totalBytes);
    },
  };
}
