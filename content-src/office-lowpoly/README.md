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
material → cor. Tema atual: "escritório de TI/QA aconchegante" — sofás e
monitores em azul, **piso interno amadeirado** (`Material`), **paredes em
tom cimento queimado** (`Material.001`), e **chão externo verde** simulando
grama pra área de lazer (`Material.002` — é o plano grande de 17.4×17.4 que
se estende além da pegada da sala em si). Esse mapeamento de qual material é
qual parte da casca (piso/parede/externo) veio de inspecionar os objetos
`room.001`, `room` e `Plane` no `.blend` original — está documentado como
comentário no próprio `style.json`. Editar e rodar `bake_lowpoly.py -- --bake`
de novo é o fluxo — ver `office-demo/README.md` pra como abrir o `.blend`
salvo (`out/lowpoly-office.blend`) e ajustar visualmente também, mesma
lógica.

## Escala — sinal misto, ainda não decidido

Avatar de referência confirmado: **1.80m**. Checando contra isso, os
números não batem de forma consistente: uma porta (`door`) tem ~1.02m de
altura — a metade de uma porta real, sugerindo que o asset inteiro precisa
de um fator ~2x igual o Kenney Furniture Kit — mas uma cadeira
(`Circle.000`, ~0.35×0.31×0.685) já está perto do tamanho real de uma
cadeira, e um 2x deixaria ela alta demais (~1.37m). Ou os objetos deste
asset não foram modelados numa escala uniforme entre si (comum em cena
amadora), ou a porta especificamente é que está fora do padrão. Não
apliquei nenhum fator de escala ainda — o render atual "parece certo" a
olho porque as proporções *relativas* entre os móveis são consistentes,
mesmo que a escala *absoluta* não esteja confirmada. Antes de posicionar
isto ao lado de um avatar de verdade (não só entre si), vale medir mais um
ou dois objetos (uma mesa, o vão de uma porta) contra os 1.80m.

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
