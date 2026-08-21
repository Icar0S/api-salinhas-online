# Office lowpoly (BlendSwap #81253)

Asset baixado do usuário no [BlendSwap](https://www.blendswap.com/blends/view/81253).
Já tem cor e bake reais agora — ver [`packages/viewer/demo/preview.html?glb=assets/lowpoly-office.glb`](../../packages/viewer/demo/preview.html?glb=assets/lowpoly-office.glb).
A versão bruta (sem cor, sem luz) continua disponível em
`assets/low-poly-office-raw.glb` só pra comparar o antes/depois.

## Licença

**Creative Commons Attribution-ShareAlike 3.0 (CC-BY-SA)**, não CC0 como o Kenney
Furniture Kit usado em `office-demo/`. Exige atribuição ao autor original e que
qualquer trabalho derivado publicado seja licenciado sob os mesmos termos —
vale uma decisão consciente do produto antes de usar em algo publicado de
verdade, não só copiar e seguir. Ver conversa no chat sobre o contexto de uso
não-comercial do salinhaonline, que muda parte dessa análise pra outros assets
mas não elimina a obrigação de atribuição nem o share-alike deste aqui.

## O que tem no arquivo

- 90 objetos de malha — na verdade **um layout de escritório inteiro já
  montado pelo autor original**: 9 baias com mesa+monitor+CPU, sofás de
  descanso, mesa de reunião oval com cadeiras, mesa redonda + banquinhos
  (copa), cozinha com fogão/geladeira/armários, 2 banheiros, 7 portas, e
  paredes de meia-altura (~1.46m — divisórias de baia, não parede até o
  teto) delimitando as áreas. Não precisou de nenhum populador tipo
  `office-demo/build_office.py` — só recolorir o que já existe.
- Nomes de objeto **genéricos** (`Cube`, `Cube.042`, `Circle`...), mas os
  **materiais** têm nomes descritivos (`couch`, `screen`, `cpu`, `kitchen`,
  `toilet`...) — o suficiente pra montar uma paleta por material sem
  precisar identificar objeto por objeto.
- Blender 2.75 (2015) — abre sem erro no Blender 4.5.

## O bug real: materiais "Diffuse BSDF", não "Principled BSDF"

Isso é de 2015 — o node **Principled BSDF nem existia ainda** (chegou no
Blender 2.79/2.8). Todo material usa **Diffuse BSDF**, que o exportador de
glTF simplesmente não reconhece — o material saía **vazio** (nem
`baseColorFactor` nenhum), por isso tudo aparecia cinza no navegador antes,
mesmo tentando mudar a cor pelo lado errado do node. `mat.diffuse_color` já
tinha as cores originais do autor guardadas (dava pra ver inspecionando em
Python), mas isso não ajuda o exporter de glTF moderno.

Solução em `bake_lowpoly.py`: para cada material com entrada em
`style.json`, o node tree é **limpo e reconstruído do zero** com um
Principled BSDF de verdade, em vez de tentar editar o node antigo. Perdeu
as cores originais do autor de propósito — a ideia era recolorir com tema
próprio mesmo, não preservar o visual de 2015.

## `style.json` — o arquivo editável

Mesma ideia do `office.json` do `office-demo/`: uma paleta mapeando nome de
material → cor. Tema atual: "escritório de TI/QA" (branco/cinza técnico,
sofás e monitores em azul). Editar e rodar `bake_lowpoly.py -- --bake` de
novo é o fluxo — ver `office-demo/README.md` pra como abrir o `.blend`
salvo (`out/lowpoly-office.blend`) e ajustar visualmente também, mesma
lógica.

## Escala — ainda não calibrada

Uma cadeira em torno de 0.35×0.31×0.685 sugere escala próxima de metros
reais, mas isso **não foi confirmado contra o tamanho do avatar/personagem
do salinhaonline**. Antes de usar isto (ou os carros, quando a licença
deles for confirmada) numa sala/pista de verdade, falta a altura de
referência do boneco.

## Reproduzir

Arquivo original em `source/` (fora do git — baixe de novo em
https://www.blendswap.com/blends/view/81253 se precisar). Com o kit
extraído:

```
blender --background --python bake_lowpoly.py -- --bake
```

Sem `--bake` só recolore e exporta rápido (sem luz), bom pra testar paleta
nova sem esperar o bake. Depois copie `out/lowpoly-office-baked.glb` pra
`packages/viewer/demo/assets/lowpoly-office.glb`.
