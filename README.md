# Íntegras em segredo de justiça · Gabinete do Des. Firmo

Plataforma para preparar a íntegra de processos em **segredo de justiça** baixada do PJe para a elaboração da minuta.

- **Agravo de Instrumento:** duas íntegras (a do agravo e a do processo de origem).
- **Apelação:** uma íntegra.

## O que faz

Devolve **um PDF só**, com três partes:

1. **Comando interno** (não integra os autos): na minuta, as partes aparecem **somente pelas iniciais** ("Maria da Silva Santos" → "M. S. S."), inclusive dentro de transcrições; na ementa, **nenhum outro elemento que permita identificá-las** (nomes de filhos e parentes, endereços, escolas, datas de nascimento, números de documentos e de outros processos). A página lista cada parte da capa do PJe, o nome nos autos e as iniciais a usar; entes públicos ficam por extenso.
2. **Parte I · versão anonimizada do texto**: o texto da íntegra com as partes pelas iniciais e CPF, RG, endereço, contatos e dados bancários omitidos (cada grupo pode ser desligado).
3. **Parte II · cópia integral**: todas as páginas da íntegra, sem alteração, com fotos e documentos digitalizados. No agravo, a íntegra do agravo e a da origem, na ordem.

Quando a capa já traz alguém só em iniciais (menor, em regra), o site procura no texto o nome por extenso que corresponde a elas. Antes de baixar, a conferência mostra onde ainda aparecem palavras dos nomes (um familiar com o mesmo sobrenome, por exemplo) para decidir com um clique.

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
