# Qualidade

## Contrato do schema

Corpus de fixtures propositalmente quebradas em `packages/schema/fixtures/invalid/`, **uma por regra do
linter** (não uma por campo do schema — as duas listas não são a mesma coisa: uma fixture pode ser
schema-válida e ainda assim reprovar em `map-lint`, ex.: hash que não bate). Cada fixture tem um
comentário (arquivo `.md` irmão) dizendo qual regra deve reprovar e por quê, para a suíte não virar uma
lista de JSONs sem contexto.

## CLI

Cada regra de `map-lint` testada isoladamente contra sua fixture correspondente, mais um teste "mapa
totalmente válido não produz nenhum erro nem aviso inesperado" — sem isso, é fácil uma regra nova
começar a disparar falso positivo em conteúdo legítimo sem ninguém notar.

## Bake de SH — teste de propriedade

O único jeito confiável de saber se a projeção está correta: erro de sinal ou normalização produz
resultado que parece plausível a olho nu.

- **Céu uniforme**: cena sintética com radiância constante em todas as direções. Analiticamente, a
  projeção SH deve ter *só* o coeficiente `l=0` não-nulo; todos os `l=1` e `l=2` devem ficar dentro de
  uma tolerância pequena (ex.: `1e-3`) de zero. Roda pelo **mesmo código de projeção** usado no pipeline
  real (não uma reimplementação em paralelo só pro teste) — senão o teste valida a fórmula, não o bug.
- **Hemisfério uniforme** (luz só de cima, zero embaixo — o caso clássico de oclusão ambiente): tem
  coeficientes `l=1` conhecidos e não-nulos no eixo vertical, segundo caso de validação além do trivial.

## Interpolação — determinismo e continuidade

Desloca a posição de consulta por um epsilon pequeno e verifica que a irradiância resultante (avaliada
numa direção de teste fixa) não salta mais que um limite proporcional ao deslocamento. Isso é o teste que
teria pego o problema de continuidade descrito em `VIEWER.md` — vale escrevê-lo **antes** de escolher
entre k-NN suave e tetraedralização, porque é o teste que decide qual das duas abordagens passa.

## API

Contrato de resposta (schema da resposta, não só status code), cabeçalhos de cache por rota, `404`
específico pra versão inexistente (não um 500 genérico), CORS rejeitando origem fora da allowlist.

## Regressão visual

Mapa de referência fixo, resolução e câmera fixas, comparação por diferença de pixel com tolerância —
não igualdade exata.

- **CI sem GPU**: Chromium headless com `--use-gl=swiftshader` (rasterizador de software) via
  Playwright, ou o teste roda dentro de um container com essa flag fixa.
- **Fragilidade real**: SwiftShader não é bit-a-bit idêntico a uma GPU real — anti-aliasing, filtragem de
  textura e até alguns detalhes de blending podem diferir o suficiente pra exigir tolerância generosa
  (percentual de pixels diferentes, não zero pixels diferentes). Congelar toda fonte de não-determinismo
  antes de capturar: sem animação, sem física, sem aleatoriedade — inclusive posição de probe ativo, que
  precisa ser determinística dado câmera e mapa fixos.

## Orçamento como teste

Build falha (exit code ≠ 0) se `budget` recalculado passar do teto configurado — triângulos, memória de
textura ou bytes de dados de probe. Roda como parte de `map-lint` em CI, não como suíte separada.

## CI

`map-lint` roda contra todo mapa do repositório de conteúdo a cada commit, saída `--format json`
consumida pelo runner. Falha de qualquer mapa quebra o build — nenhum mapa inválido chega a ser
publicado.
