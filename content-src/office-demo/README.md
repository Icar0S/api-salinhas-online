# Office demo

Escritório de exemplo completo — o tipo de mapa que a API serviria de verdade
para o salinhaonline.com.br. **Ainda não é o formato oficial** (mesma ressalva
do `content-src/quality-test-room/`): o bake é vertex color, não a
textura+lightmap que `map.schema.json` prevê hoje, e isto não passa pelo
`map-build`/`map-lint` reais.

12 baias de mesa individuais, 2 salas de reunião, war room, cafeteria e
lounge — 17 salas, ~80×30m, montadas por script a partir do
[Kenney Furniture Kit](https://kenney.nl/assets/furniture-kit) (CC0) e
iluminadas com bake real de Cycles (GI, sombra suave, brilho de monitor)
assado em vertex color, igual ao `quality-test-room`.

O resultado (`packages/viewer/demo/assets/office.glb`, ~3.4MB) já está
commitado — `pnpm run dev` mostra ele sem precisar rodar nada disto de novo.

## O arquivo editável: `office.json`

Duas coisas mudam sem tocar Python:

- **`palette`** — recolore os 15 materiais que o kit inteiro compartilha
  (`wood`, `metal`, `carpet`, etc. — ver o próprio arquivo). Como quase toda
  peça do kit usa um desses 15 nomes, mudar a paleta muda a identidade visual
  do escritório inteiro de uma vez.
- **`layout`** — a planta baixa: cada sala é `{ id, type, x, y, w, d, door }`
  em tiles (posição/tamanho antes da escala global 2x). `type` decide qual
  função de `build_office.py` popula a sala (`desk-bay`, `meeting-room`,
  `war-room`, `cafeteria`, `lounge`). Adicionar uma sala nova é adicionar uma
  entrada na lista — o script cuida de paredes, porta, teto e luz de teto
  automaticamente via `build_room_shell()`.

Editar `office.json` e rodar `build_office.py -- --bake` de novo é o fluxo
completo (bake demora, ver tempos abaixo).

## Editar visualmente (abrir no Blender de verdade)

`office.json` é dado (posição, cor) — não dá pra "modelar" nele. Pra
arrastar móveis com o mouse, ver de qualquer ângulo, ou adicionar peças do
kit à mão, você abre o **arquivo `.blend` de verdade**, não o JSON:

1. Rode o script **sem** `--bake` primeiro (rápido, sem luz — só quer olhar
   a geometria) ou **com** `--bake` (mais lento, já com a iluminação real).
   Os dois salvam `out/office.blend`.
2. Abra o Blender normal (não `--background`) e dê **File > Open**, ou
   simplesmente dê duplo-clique em `out/office.blend` no explorador de
   arquivos (o instalador associa `.blend` ao Blender).
3. Navegação: botão do meio do mouse arrasta pra orbitar, scroll pra zoom,
   Shift+meio pra pan. Clique num objeto pra selecionar, `G` pra mover,
   `R` pra rotacionar, `S` pra escalar.
4. Cada móvel é um **Empty** chamado `placer_<nome>.glb` com a malha de
   verdade como filho — selecione e mova o *placer*, não a malha, senão a
   posição relativa se perde.

**Importante:** editar no Blender é uma edição avulsa, manual — não
alimenta `office.json` de volta. Se você mover uma mesa no Blender e depois
editar `office.json` e rodar o script de novo, o `office.blend` é
regenerado do zero e a mudança manual se perde. Os dois fluxos são
separados de propósito:

- **Mudança estrutural** (posição/tamanho de sala, cor da paleta, sala
  nova) → editar `office.json`, rodar o script. Reproduzível, documentado,
  seguro de repetir.
- **Ajuste fino visual** (essa cadeira ficou torta, quero um vaso a mais
  aqui) → abrir o `.blend`, arrastar, salvar (Ctrl+S), e rodar:
  ```
  blender --background --python bake_from_blend.py -- out/office.blend out/office-baked.glb
  ```
  Isso assa a iluminação de verdade em cima da geometria editada (o
  `.blend` salvo por `build_office.py` guarda só a geometria/material, não
  a luz — ela só existe em memória durante o bake, então um export direto
  do `.blend` sairia sem luz nenhuma). Depois copie
  `out/office-baked.glb` pra `packages/viewer/demo/assets/office.glb`.

Se um dia isso crescer, dá pra fazer o script *importar* um `.blend`
editado à mão em vez de sempre montar do zero — não fiz isso agora porque
o fluxo teria que decidir o que é "estrutura vinda do JSON" vs "ajuste
manual preservado", e isso é uma decisão de arquitetura, não só código.

## O que cada `type` de sala popula

| type | mobília |
|---|---|
| `desk-bay` | mesa (na parede oposta à porta), cadeira, monitor, teclado, mouse, planta |
| `meeting-room` | mesa central, 4 cadeiras ao redor, tela na parede |
| `war-room` | mesa maior, 6 cadeiras (3 de cada lado), tela na parede, planta |
| `cafeteria` | balcão de cozinha, geladeira, cafeteira, mesa redonda, 2 banquinhos, planta |
| `lounge` | 2 sofás, mesa de centro, tapete, 2 plantas |

## Erros reais encontrados no caminho (pra não repetir)

- **Mesa sumindo em todas as 12 baias**: a fórmula de `place_corner` pra
  rotação 180° estava certa, mas o número que eu passei de mão empurrava a
  mesa ~0.3m além da parede — ela ficava atrás da geometria da parede,
  invisível de cima. Corrigido calculando a posição a partir das dimensões
  reais da mesa (`dims("desk.glb")`) em vez de um número chutado.
- **Baias com porta ao norte**: a mobília estava sempre virada pra "parede
  norte", então nas 6 baias com porta ao norte a mesa ficava colada na porta
  em vez de na parede oposta. `populate_desk_bay` agora decide o lado pela
  direção da porta.
- **Checagem sistemática**: depois desses dois bugs, adicionei uma validação
  automática (bounding box de cada móvel contra os limites da sala,
  ver `WARN_OOB` em `build_office.py`) em vez de vasculhar screenshot por
  screenshot — achou mais 5 casos de móvel encostando/atravessando parede em
  segundos, não minutos.
- **Salas flutuando no vazio**: cada sala tinha seu próprio piso, mas o
  espaço *entre* elas (o "pátio") não tinha nada — de cima parecia um
  arquipélago de caixas soltas, não um escritório acessível. Corrigido com
  um plano de chão único (`ground`) cobrindo a caixa delimitadora de todas
  as salas, mais um sol (`CampusSun`) pra iluminar essa área externa — sem
  ele o chão bakeava quase preto (só sobrava o ambient fraco do world).
- **Vertex color voltando branco depois de reabrir o .blend**: o truque de
  ligar um node `ShaderNodeVertexColor` na Base Color pra fazer o
  exportador reconhecer o atributo "Bake" como `COLOR_0` (ver commit
  anterior) funcionou na sessão original do Blender, mas quebrou de forma
  silenciosa ao reabrir o `.blend` numa sessão nova (`bake_from_blend.py`)
  — o exportador sintetizava um `COLOR_0` branco falso e mandava o dado
  real como `COLOR_1`, que o three.js nem lê. Trocado pelo parâmetro
  `export_vertex_color="ACTIVE"` do próprio operador de export, que manda
  o atributo de cor ativo direto, sem depender de detectar node nenhum no
  grafo do material — mais simples e não tem esse problema de sessão.

## Reproduzir / editar

1. Baixe o kit CC0 (mesmo do `quality-test-room`, redundante de propósito —
   cada `content-src/*` é independente):
   ```
   curl -L -o kenney-furniture-kit.zip https://kenney.nl/media/pages/assets/furniture-kit/440e0608a4-1677580847/kenney_furniture-kit.zip
   unzip kenney-furniture-kit.zip -d kenney-furniture-kit
   ```
2. Edite `office.json` (paleta e/ou planta baixa).
3. Rode:
   ```
   blender --background --python build_office.py -- --bake
   ```
   Sem `--bake` monta e exporta rápido (sem luz), bom pra checar a planta
   baixa antes do bake caro. Com GPU OptiX o bake dos ~600 objetos leva
   minutos; sem GPU, bem mais.
4. Copie `out/office-baked.glb` pra `packages/viewer/demo/assets/office.glb`.

Licença dos assets: Kenney Furniture Kit é CC0.
