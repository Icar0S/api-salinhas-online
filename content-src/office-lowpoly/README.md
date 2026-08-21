# Office lowpoly (BlendSwap #81253)

Asset baixado do usuário no [BlendSwap](https://www.blendswap.com/blends/view/81253)
— **ainda não integrado a nada**, só exportado bruto pra dar pra olhar no navegador
(`packages/viewer/demo/assets/low-poly-office-raw.glb`, via
[`preview.html`](../../packages/viewer/demo/preview.html)).

## Licença — atenção, é diferente do resto do projeto

**Creative Commons Attribution-ShareAlike 3.0 (CC-BY-SA)**, não CC0 como o Kenney
Furniture Kit usado em `office-demo/`. Isso significa, se este asset (ou algo
derivado dele) for publicado via a API:

- **Atribuição obrigatória** ao autor original do blend.
- **Share-alike**: qualquer trabalho derivado publicado precisa ser licenciado
  sob os mesmos termos (CC-BY-SA) — isso pode entrar em conflito com a ideia de
  um mapa "proprietário" do salinhaonline, dependendo de como vocês pretendem
  licenciar o produto final. Vale uma decisão consciente antes de usar isto em
  produção, não só copiar e seguir.

## O que tem no arquivo

- 90 objetos de malha, **só mobília** — sem paredes/teto (a cena não passa de
  ~1.47m de altura, então isto é pra combinar com uma casca de sala feita à
  parte, não uma sala pronta como o `office-demo/`).
- Tem **textura de verdade** (`floor texture office.png`, 1024×1024) e UV —
  diferente do Kenney (material chapado sem textura). Isso muda a técnica de
  bake que faria sentido aqui: texture bake (o que `docs/FORMAT.md` já prevê)
  se encaixa melhor que vertex color pra este asset especificamente.
- Nomes de objeto **genéricos** (`Cube`, `Cube.001`, `Circle`...) — ao
  contrário do Kenney (`desk.glb`, `chairDesk.glb`...), não dá pra saber qual
  objeto é qual móvel só pelo nome. Precisa abrir no Blender e identificar
  visualmente antes de escrever qualquer populador automático tipo os de
  `office-demo/build_office.py`.
- Blender 2.75 (2015) — abre sem erro no Blender 4.5, só um aviso benigno de
  UI.

## Escala — ainda não calibrada

As dimensões dos objetos (ex.: uma cadeira em torno de 0.35×0.31×0.685) sugerem
escala próxima de metros reais, mas isso **não foi confirmado contra o tamanho
do avatar/personagem do salinhaonline** — essa informação não está disponível
neste repositório. Antes de usar qualquer peça daqui (ou os carros, quando
chegarem) numa sala/pista de verdade, alguém precisa informar a altura de
referência do boneco (ou um objeto de escala conhecida, tipo "a mesa do
Kenney tem X metros e deve bater com isto aqui").

## Reproduzir

Arquivo original baixado em `source/` (fora do git — CC-BY-SA permite
redistribuir com atribuição, mas manter fora do repo por consistência com o
resto de `content-src/`, que trata download de terceiro como reproduzível, não
vendorizado). Baixe de novo em
https://www.blendswap.com/blends/view/81253 se precisar.
