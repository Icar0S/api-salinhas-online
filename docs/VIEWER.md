# Renderizador de referência (packages/viewer)

Biblioteca Three.js embutível — `apps/api` ou a aplicação principal (salinhaonline.com.br) importa isso
como dependência. Uma página de demonstração separada consome a biblioteca; a biblioteca não sabe que a
demo existe.

## Módulos

- **ManifestLoader** — busca `map.json` por URL, valida `schemaVersion` contra o range suportado pelo
  viewer, resolve `assetRef` para URLs reais.
- **AssetLoader** — baixa assets com progresso real (soma de `assets[].bytes` como denominador), carrega
  variante de iluminação ativa primeiro, demais sob demanda.
- **BakedMaterial** — reimplementação da técnica do `my-room-in-3d` (não o código, a técnica): shader que
  faz `mix(mix(day, night, uNightMix), neutral, uNeutralMix)` e aplica blend por canal do lightmap para
  cada fonte nomeada. `flipY = false` e encoding sRGB nas texturas — o detalhe que sempre pega quem faz
  bake pela primeira vez, documentado aqui para não repetir o erro.
- **ProbeVolume** — carrega `positions.bin` + `coefficients_<variant>.bin`, constrói estrutura espacial
  (k-d tree) para consulta de vizinhos.
- **ProbeSampler** — por objeto dinâmico:
  - encontra k vizinhos mais próximos;
  - descarta candidato se um raycast contra o proxy de colisão intercepta parede entre o probe e o ponto
    de consulta (guarda de visibilidade — sem isso, luz de fora vaza pra dentro através de paredes finas,
    que é o bug visual mais comum da técnica);
  - pondera por distância inversa e soma `SH_total = SH_base + Σ (SH_fonte_i × cor_i × intensidade_i)`,
    aproveitando a linearidade de SH;
  - reavalia por **distância percorrida**, não por tempo (a um objeto rápido, reavaliação temporal pula
    probes inteiros e a luz pisca) e faz lerp dos coeficientes entre reavaliações.
- **DynamicLitMaterial** — cada objeto dinâmico carrega seus 9 `vec3` (27 floats) como uniforms e avalia
  irradiância L2 no fragment shader. Implementado via `onBeforeCompile` sobre `MeshStandardMaterial` (não
  um `ShaderMaterial` do zero), porque isso preserva o pipeline PBR padrão (rugosidade/metalicidade —
  importa para a pintura do veículo no modo garagem) e só substitui o termo de luz indireta ambiente pelo
  resultado da avaliação SH. `THREE.LightProbe` é global de cena e não serve aqui: um virtual office tem
  vários avatares espalhados, cada um precisa da sua própria amostra.
- **BlobShadow** — decal circular com alpha, sob os pés/base do objeto dinâmico, para ancoramento visual
  sem custo de shadow map.
- **CollisionController** — movimento de câmera/avatar com colisão contra os proxies declarados.
- **DebugOverlay** — wireframe de colisores e zonas, marcadores de spawn point, **marcadores de probe
  coloridos pela irradiância resultante** (avaliação em tempo real da SH em uma direção fixa — economiza
  horas de diagnóstico visual quando a cobertura está ruim), HUD com FPS, draw calls, triângulos e probe
  ativo por objeto selecionado.

## Continuidade da interpolação — cuidado de desenho

k-NN com peso por distância inversa **não é continuamente contínuo** no instante em que um probe entra ou
sai do conjunto dos k vizinhos mais próximos — mesmo com a mitigação de "reavaliar por distância
percorrida", que só limita a frequência da reavaliação, não elimina o degrau de peso na troca de conjunto.
Ver seção de riscos no `PLAN.md`: recomendação é peso radial suave (ex.: Wendland/Gaussiana truncada, que
vai a zero continuamente na borda do raio de influência) em vez de top-k rígido, ou — solução mais forte e
mais cara de construir — interpolação baricêntrica sobre uma tetraedralização de Delaunay dos probes,
calculada em `map-build` e servida como mais um asset. Ficar com k-NN suave para v1; tetraedralização é
candidato de v2 se o pop for perceptível no modo garagem em velocidade real.
