# Íntegras em segredo de justiça · Gabinete do Des. Firmo

Plataforma para preparar a íntegra de processos em **segredo de justiça** baixada do PJe para a elaboração da minuta.

- **Agravo de Instrumento:** duas íntegras (a do agravo e a do processo de origem).
- **Apelação:** uma íntegra.

## O que faz

Para quem usa inteligência artificial (Claude, Copilot) em processos em **segredo de justiça**: devolve **um PDF só**, com três partes.

1. **Comando interno** (1 página, não integra os autos): em toda a minuta, as partes **somente pelas iniciais** ("Maria da Silva Santos" → "M. S. S."), inclusive em transcrições; **relatório e voto** com base na íntegra completa, tratando dos dados específicos necessários ao julgamento; **ementa** a partir do texto anonimizado, sem nenhum elemento que identifique as partes. A página lista cada parte, o nome nos autos e as iniciais; entes públicos ficam por extenso.
2. **Parte I · texto anonimizado**: o texto da íntegra com as partes pelas iniciais e CPF, RG, endereço, contatos e dados bancários omitidos.
3. **Parte II · íntegra completa**: todas as páginas, sem alteração, com fotos e documentos. No agravo, a do agravo e a da origem, na ordem.

Entram no comando as partes da capa do PJe e as de outras capas juntadas aos autos (herdeiros, inventariante, executado etc.). Quando a capa traz alguém só em iniciais (menor, em regra), o site acha o nome por extenso no texto.

Fundamento: Resolução CNJ nº 615/2025, art. 19, § 3º, IV, e art. 30, § 1º (anonimização na origem, antes do envio à solução de IA).

## Privacidade

Tudo roda **no navegador**, no computador de quem usa. O PDF não é enviado a servidor algum e nada fica guardado. O site é estático (GitHub Pages) e a política de segurança da página bloqueia conexões com outros endereços. As bibliotecas (pdf.js para ler o texto e pdf-lib para montar o PDF) estão copiadas no próprio repositório, sem CDN.

## Desenvolvimento

```bash
python3 -m http.server 8765      # abrir http://localhost:8765
node testes/teste.mjs            # teste com o PDF fictício
python3 testes/gerar_exemplo.py  # refaz o PDF fictício (precisa de PyMuPDF)
```

Nunca coloque autos reais neste repositório: o `.gitignore` barra PDFs, exceto o exemplo fictício.

---

Plataforma feita por **Lucas Falcão Fialho** · T322195 · GDJFRS

Bibliotecas: [pdf.js](https://github.com/mozilla/pdf.js) (Apache 2.0) e [pdf-lib](https://github.com/Hopding/pdf-lib) (MIT), licenças em `vendor/`.

Ao publicar mudança, troque o `?v=` de `index.html` e dos `import` de `assets/app.js` (evita o navegador misturar arquivo novo com antigo em cache).
