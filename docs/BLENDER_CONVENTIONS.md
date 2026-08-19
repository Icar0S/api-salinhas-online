# Convenção de autoria no Blender

Este guia é o que permite criar um mapa novo sem escrever código. Se você está montando o segundo mapa
deste projeto, provavelmente só precisa deste documento e do `map-lint` rodando ao final.

## Categorias de objeto (por prefixo do nome)

| Prefixo | Categoria | Vira o quê no manifesto |
|---|---|---|
| (sem prefixo) | Geometria de render | Malha assada, parte do GLB principal |
| `trimesh_` | Colisão de forma arbitrária | Proxy de colisão exato, mais caro — use com moderação |
| `hull_` | Colisão convexa | Proxy de colisão barato para objetos convexos (mesas, caixas) |
| `cuboid_` | Colisão caixa | Mais barato ainda — paredes, chão, blocos |
| `tube_` | Colisão cilindro/cápsula | Colunas, tubos, corrimãos |
| `ball_` | Colisão esfera | Objetos aproximadamente esféricos |
| `trigger_` | Zona de forma complexa | Exceção — use só quando `zones[].shape` (esfera/caixa) não representa a área |
| `probe_` | Ponto de amostra de SH | Vira uma entrada em `lighting.probes` |
| `spawn_` | Ponto de entrada | Vira uma entrada em `spawnPoints` (Empty, o eixo -Y aponta pra frente do avatar) |
| `nav_` | Polígono navegável | Malha plana (XZ) cuja projeção vira `collision.navPolygons` |

Todo objeto de colisão carrega `userData` (Custom Properties no Blender) para atrito/restituição/categoria:

```
friction: 0.8        # 0-1
restitution: 0.1      # 0-1, quicar
category: "solid"     # "solid" | "walkable-only" (avatar atravessa mas veículo não, etc.)
```

## Fontes de luz nomeadas

Cada fonte que entra no lightmap **e** no bake de SH é um Empty (tipo "Plain Axes" por clareza), nomeado
livremente (`light_ceiling-lamp`, `light_tv`), com Custom Properties:

```
channel: "r"           # "r" | "g" | "b" — canal do lightmap que esta fonte controla
color: [1.0, 0.92, 0.78]
intensity: 1.4
radius: 3.0
```

O `id` da fonte no manifesto é o nome do Empty sem o prefixo `light_`.

## Probes (`probe_*`)

Um Empty por probe. **Densidade não é uniforme** — a regra é por tipo de região, não um espaçamento fixo:

| Região | Espaçamento sugerido | Por quê |
|---|---|---|
| Interior com janela, perto da abertura | 0.5 – 1.0 m | Gradiente de luz forte e rápido |
| Interior, longe de aberturas | 1.5 – 2.5 m | Luz mais uniforme |
| Boca de túnel / transição garagem-pista | 0.3 – 0.6 m, em leque | Transição sol-sombra é o pior caso de aliasing |
| Pista aberta, só sol e céu | 4 – 8 m | Gradiente quase nulo entre probes |
| Sob estrutura (marquise, ponte) | 1.0 m, mais denso na borda da sombra | Mesma lógica da boca de túnel |

Regra prática: se você conseguir ver a olho nu, no viewport do Blender com "Shading > Rendered",
uma mudança perceptível de luz ambiente entre dois pontos, tem que caber um probe entre eles.

**Erros de autoria mais comuns** (o que `map-lint` pega, mas é mais rápido evitar):

- Probe dentro de parede ou de outra geometria sólida — sai com todos os coeficientes zerados ou lixo.
- Probe fora dos limites do mapa ou abaixo do chão.
- Esquecer de adicionar probes numa área nova depois de expandir o layout — o sintoma é luz "chapada"
  onde deveria variar.
- Colocar poucos probes numa transição sol/sombra achando que "a interpolação resolve" — ela resolve
  suavizar o degrau, não inventar dado que não foi amostrado.

## Superfícies interativas

Objeto de render nomeado `screen_*`, `whiteboard_*` ou `projector_*`. A normal da face principal e as
dimensões (bounding box local) viram `position`/`normal`/`size` no manifesto automaticamente durante o
build — não precisa preencher isso à mão.

## Circuito (extensão)

- Curva do tipo Bezier/NURBS nomeada `circuit_spline`, fechada se for volta única.
- Empty `circuit_start` na linha de largada, eixo -Y aponta o sentido de tráfego.
- Empties `checkpoint_01`, `checkpoint_02`, ... em ordem.
- Empties `respawn_*` com Custom Property `afterCheckpoint: "checkpoint_02"`.

## Variantes de iluminação

Uma cena Blender por variante (`day`, `night`, `neutral`, ou nome livre), com as mesmas fontes de luz
nomeadas ligadas/desligadas ou com intensidade diferente conforme a variante. `map-build` assa cada
variante separadamente — geometria e probes são compartilhados, só a luz muda.
