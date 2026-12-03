// Teste com o PDF fictício: node testes/teste.mjs
import * as pdfjs from "../vendor/pdfjs/pdf.min.mjs";
import fs from "node:fs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { extrairPdf } from "../assets/extrair.js";
import * as A from "../assets/anonimizador.js";
import { montarSaida, textoComando } from "../assets/comando.js";

const PDFLib = createRequire(import.meta.url)("../vendor/pdf-lib/pdf-lib.min.js");
pdfjs.GlobalWorkerOptions.workerSrc = new URL("../vendor/pdfjs/pdf.worker.min.mjs", import.meta.url).href;
const base = new URL("../", import.meta.url).pathname;
const bytes = fs.readFileSync(new URL("./exemplo_ficticio.pdf", import.meta.url));
const ler = (b) => extrairPdf(pdfjs, new Uint8Array(b), { base });
const so = (t) => t.replace(/\s+/g, " ");

// capa e partes
const paginas = await ler(bytes);
const capa = A.lerCapa(paginas);
assert.equal(capa.numero, "0700000-00.2026.8.07.0004");
assert.match(capa.sigilo, /Segredo/);
assert.deepEqual(capa.partes.map((p) => p.papel), ["APELANTE", "ADVOGADO", "APELADO", "APELADO", "TERCEIRO INTERESSADO", "FISCAL DA LEI"]);
const pessoas = A.pessoasDosAutos([{ capa, paginas }]);
const por = (ini) => pessoas.find((p) => p.rotulo === ini);
assert.equal(pessoas.length, 5, "o menor aparece duas vezes na capa e vira uma pessoa só");
assert.equal(por("J. P. M.").ativo, false, "advogada fica");
assert.deepEqual(por("P. H. S. T.").apelidos.map(A.chave), ["pedro henrique souza tavares"], "nome por extenso do menor achado pelas iniciais");
assert.equal(paginas.filter((p) => p.vazia).length, 1, "página digitalizada detectada");
const ente = pessoas.find((p) => p.tipo === "ente");
ente.ativo = true; // listado no comando como "por extenso", mas nunca trocado no texto

// versão anonimizada
const cats = new Set(A.CATEGORIAS.map((c) => c.id));
const r = A.anonimizarPaginas(paginas.map((p) => p.texto), pessoas, cats);
const anonTxt = r.paginas.join("\n");
for (const proibido of ["Mariana", "MARIANA", "Roberto", "ROBERTO", "Tavares", "TAVARES", "Pedro", "PEDRO", "Henrique", "123.456.789-09", "98765432100", "1.234.567", "99876-5432", "mariana.tavares@", "QNM 12", "72215-120", "Acácias", "56789-0", "000.***.***-00", "listView"]) {
  assert.ok(!anonTxt.includes(proibido), "ainda aparece na versão anonimizada: " + proibido);
}
for (const fica of ["M. S. T.", "R. C. D. T.", "P. H. S. T.", "Juliana Prado Montenegro", "Ministério Público do Distrito Federal", "Num. 11111111 - Pág. 1"]) {
  assert.ok(anonTxt.includes(fica), "devia aparecer: " + fica);
}
assert.ok(!anonTxt.includes("T.."), "sem ponto duplo depois das iniciais");
assert.ok(A.vestigios(r.paginas, pessoas).some((g) => A.chave(g.nome) === "helena de souza rocha"), "avó com o mesmo sobrenome aparece na conferência");

// PDF único: comando + Parte I + Parte II (aqui com duas íntegras, como num agravo)
const dados = {
  processo: "Agravo de Instrumento nº 0700000-00.2026.8.07.0004",
  sigilo: capa.sigilo,
  data: "03/12/2026",
  linhas: pessoas.filter((p) => p.ativo).map((p) => ({ papel: p.papeis.join(" / "), nome: p.nome, extenso: p.apelidos, minuta: p.tipo === "ente" ? "por extenso" : p.rotulo })),
};
const secao = (titulo) => ({ titulo, paginas: r.paginas.map((texto, i) => ({ n: i + 1, total: paginas.length, texto, vazia: paginas[i].vazia })) });
const saida = await montarSaida(
  PDFLib,
  [{ bytes }, { bytes }],
  dados,
  { resumo: "Texto extraído da íntegra, com as partes pelas iniciais.", secoes: [secao("Íntegra do agravo de instrumento"), secao("Íntegra do processo de origem")] },
  [{ titulo: "Íntegra do agravo de instrumento", total: paginas.length }, { titulo: "Íntegra do processo de origem", total: paginas.length }],
);
const novo = await ler(saida);
const N = paginas.length;
const inicio = novo.length - 2 * N; // índice (0) da 1ª página da cópia integral
assert.ok(inicio >= 3, "comando, Parte I e separador vêm antes");
for (let k = 0; k < 2; k++) for (let i = 0; i < N; i++) assert.equal(novo[inicio + k * N + i].texto, paginas[i].texto, `cópia integral ${k + 1}, página ${i + 1} igual à original`);
const textos = novo.map((p) => so(p.texto));
assert.match(textos[0], /COMANDO INTERNO/);
assert.ok(textos[0].includes("Nome nos autos: P. H. S. T. (nos autos também: PEDRO HENRIQUE SOUZA TAVARES) Na minuta: P. H. S. T."));
assert.ok(textos.some((t) => t.includes("Versão anonimizada do texto")), "tem a Parte I");
const parteI = textos.slice(0, inicio - 1).join(" ");
assert.ok(!/Mariana|MARIANA|ROBERTO|123\.456/.test(parteI.split("Versão anonimizada do texto")[1]), "Parte I sem nomes");
assert.match(textos[inicio - 1], new RegExp(`Cópia integral .*páginas ${inicio + 1} a ${inicio + N} deste PDF`), "separador aponta as páginas certas");
assert.ok(textoComando(dados).includes("Na minuta: M. S. T."));
console.log(`ok: todos os testes passaram (${novo.length} páginas: ${inicio - 1} de comando e Parte I, 1 separador, ${2 * N} da cópia integral)`);
