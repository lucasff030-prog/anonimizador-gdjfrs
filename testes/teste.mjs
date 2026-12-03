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
assert.equal(pessoas.filter((p) => p.origem === "capa").length, 5, "o menor aparece duas vezes na capa e vira uma pessoa só");
assert.equal(por("J. P. M.").ativo, false, "advogada fica");
assert.deepEqual(por("P. H. S. T.").apelidos.map(A.chave), ["pedro henrique souza tavares"], "nome por extenso do menor achado pelas iniciais");
assert.equal(paginas.filter((p) => p.vazia).length, 1, "página digitalizada detectada");
const ente = pessoas.find((p) => p.tipo === "ente");
ente.ativo = true; // listado no comando como "por extenso", mas nunca trocado no texto

// partes de outra capa juntada aos autos
assert.deepEqual(A.partesEmOutrasCapas(["Partes Advogados\nJOAO FICTICIO DA SILVA (ADVOGADO) MARIA EXEMPLO DUARTE (HERDEIRO)\nCARLOS TESTE DUARTE (INVENTARIANTE)\no réu (APELANTE) disse\nM. P. S. (APELADO)"]),
  [{ nome: "MARIA EXEMPLO DUARTE", papel: "HERDEIRO" }, { nome: "CARLOS TESTE DUARTE", papel: "INVENTARIANTE" }]);

// texto anonimizado (Parte I)
const cats = new Set(A.CATEGORIAS.map((c) => c.id));
const r = A.anonimizarPaginas(paginas.map((p) => p.texto), pessoas, cats);
const anonTxt = r.paginas.join("\n");
for (const proibido of ["Mariana", "MARIANA", "Roberto", "ROBERTO", "Tavares", "TAVARES", "Pedro", "PEDRO", "Henrique", "123.456.789-09", "98765432100", "1.234.567", "99876-5432", "mariana.tavares@", "QNM 12", "72215-120", "Acácias", "56789-0", "000.***.***-00", "listView"]) {
  assert.ok(!anonTxt.includes(proibido), "ainda aparece no texto anonimizado: " + proibido);
}
for (const fica of ["M. S. T.", "R. C. D. T.", "P. H. S. T.", "Juliana Prado Montenegro", "Ministério Público do Distrito Federal", "Num. 11111111 - Pág. 1"]) {
  assert.ok(anonTxt.includes(fica), "devia aparecer: " + fica);
}
assert.ok(!anonTxt.includes("T.."), "sem ponto duplo depois das iniciais");

// PDF único: comando (1 página) + Parte I + separador + íntegras completas (aqui duas, como num agravo)
const dados = {
  processo: "Agravo de Instrumento nº 0700000-00.2026.8.07.0004",
  sigilo: capa.sigilo,
  data: "03/12/2026",
  linhas: pessoas.filter((p) => p.ativo).map((p) => ({ papel: p.papeis.join(" / "), nome: p.nome, extenso: p.apelidos, minuta: p.tipo === "ente" ? "por extenso" : p.rotulo })),
};
const N = paginas.length;
const secao = (titulo) => ({ titulo, paginas: r.paginas.map((texto, i) => ({ n: i + 1, total: N, texto, vazia: paginas[i].vazia })) });
const ints = [{ titulo: "Íntegra do agravo de instrumento", total: N }, { titulo: "Íntegra do processo de origem", total: N }];
const anon = { resumo: "Texto extraído da íntegra, com as partes pelas iniciais.", secoes: [secao(ints[0].titulo), secao(ints[1].titulo)] };
const novo = await ler(await montarSaida(PDFLib, [{ bytes }, { bytes }], dados, anon, ints));
const textos = novo.map((p) => so(p.texto));
const inicio = novo.length - 2 * N; // índice (0) da 1ª página da íntegra
for (let k = 0; k < 2; k++) for (let i = 0; i < N; i++) assert.equal(novo[inicio + k * N + i].texto, paginas[i].texto, `íntegra ${k + 1}, página ${i + 1} igual à original`);
assert.match(textos[0], /COMANDO INTERNO/);
assert.ok(!/COMANDO INTERNO DO GABINETE \(continuação\)/.test(textos[1]), "comando cabe em 1 página");
assert.match(textos[1], /Texto anonimizado/, "Parte I logo depois do comando");
const nI = inicio - 2; // páginas da Parte I (tirando comando e separador)
assert.ok(textos[0].includes(`Parte I, o texto da íntegra já anonimizado (páginas 2 a ${1 + nI})`), "comando aponta a Parte I");
assert.ok(textos[0].includes(`íntegra do agravo de instrumento (páginas ${inicio + 1} a ${inicio + N}); íntegra do processo de origem (páginas ${inicio + N + 1} a ${inicio + 2 * N})`), "comando aponta as íntegras");
assert.match(textos[inicio - 1], new RegExp(`Íntegra completa .*páginas ${inicio + 1} a ${inicio + N} deste PDF`), "separador aponta as páginas certas");
assert.ok(textos[0].includes("Nome nos autos: P. H. S. T. (nos autos também: PEDRO HENRIQUE SOUZA TAVARES) Na minuta: P. H. S. T."));
assert.ok(!textos[0].includes("JULIANA"), "advogada não entra no comando");
assert.ok(textos[0].includes("2. Relatório e voto: com base na íntegra completa.") && textos[0].includes("base do relatório e do voto") && textos[0].includes("A ementa toma por base o texto anonimizado (Parte I)"), "comando separa voto (íntegra) e ementa (Parte I)");
assert.ok(!/Mariana|MARIANA|ROBERTO|123\.456/.test(textos.slice(1, inicio - 1).join(" ")), "Parte I sem nomes");
assert.ok(textoComando(dados, { parteI: null, integrais: ints }).includes("Na minuta: M. S. T."));

// muitas partes: o comando continua numa página só
const muitas = { ...dados, linhas: Array.from({ length: 14 }, (_, i) => ({ papel: "INTERESSADO", nome: `PESSOA FICTÍCIA NÚMERO ${i + 1} DA SILVA`, extenso: [], minuta: `P. F. N. ${i + 1}` })) };
const cheio = (await ler(await montarSaida(PDFLib, [{ bytes }], muitas, { resumo: "x", secoes: [secao("Íntegra da apelação")] }, [{ titulo: "Íntegra da apelação", total: N }]))).map((p) => so(p.texto));
assert.ok(cheio[0].includes("P. F. N. 14") && /Texto anonimizado/.test(cheio[1]), "14 partes ainda cabem em 1 página de comando");
console.log(`ok: todos os testes passaram (${novo.length} páginas: 1 de comando, ${nI} da Parte I, 1 separador, ${2 * N} da íntegra)`);
