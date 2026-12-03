import * as pdfjs from "../vendor/pdfjs/pdf.min.mjs";
import { extrairPdf } from "./extrair.js";
import * as A from "./anonimizador.js";
import { montarSaida, textoComando, REGRA_INICIAIS, REGRA_EMENTA, REGRA_PARTES } from "./comando.js";

pdfjs.GlobalWorkerOptions.workerSrc = new URL("../vendor/pdfjs/pdf.worker.min.mjs", import.meta.url).href;
const BASE = new URL("../", import.meta.url).href;

const TIPOS = {
  agi: {
    nome: "Agravo de Instrumento",
    ajuda: "Baixe no PJe a íntegra do agravo e a íntegra do processo de origem. Se o PJe dividiu alguma delas em partes, solte todas as partes no mesmo quadro, na ordem.",
    slots: [
      { id: "agravo", titulo: "Íntegra do agravo de instrumento", curto: "Agravo" },
      { id: "origem", titulo: "Íntegra do processo de origem", curto: "Origem" },
    ],
  },
  apc: {
    nome: "Apelação Cível",
    ajuda: "Baixe no PJe a íntegra dos autos da apelação. Se o PJe dividiu a íntegra em partes, solte todas, na ordem.",
    slots: [{ id: "apelacao", titulo: "Íntegra da apelação", curto: "Apelação" }],
  },
};

const NOMES_TIPO = {
  pf: "Pessoa física",
  pj: "Pessoa jurídica",
  ente: "Ente público",
  advogado: "Advogado(a)",
  auxiliar: "Perito / auxiliar",
  manual: "Acrescentado",
};

const estado = {
  tipo: null,
  arquivos: {},
  pessoas: [],
  pessoasDe: "",
  docs: [],
  categorias: new Set(A.CATEGORIAS.filter((c) => c.padrao).map((c) => c.id)),
  ignorados: new Set(),
  resultado: null,
  seq: 0,
};

// ---------------------------------------------------------------------------------------------
// utilidades

const $ = (sel) => document.querySelector(sel);

function h(tag, props, ...filhos) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k in el && typeof v !== "string") el[k] = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const f of filhos.flat(Infinity)) {
    if (f === undefined || f === null || f === false) continue;
    el.append(f instanceof Node ? f : document.createTextNode(String(f)));
  }
  return el;
}

function svg(caminho, vb = "0 0 24 24") {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", vb);
  s.setAttribute("aria-hidden", "true");
  s.innerHTML = caminho;
  return s;
}
const ICONE = {
  pdf: '<path d="M6 2.8h8l4.2 4.2V20a1.2 1.2 0 0 1-1.2 1.2H6A1.2 1.2 0 0 1 4.8 20V4A1.2 1.2 0 0 1 6 2.8z" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M14 2.8V7h4.2" fill="none" stroke="currentColor" stroke-width="1.6"/><text x="12" y="17" font-size="5.6" font-weight="700" text-anchor="middle" fill="currentColor" font-family="sans-serif">PDF</text>',
  subir: '<path d="M12 16V5M7.5 9.5 12 5l4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M4.5 15.5v2.7A1.8 1.8 0 0 0 6.3 20h11.4a1.8 1.8 0 0 0 1.8-1.8v-2.7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  baixar: '<path d="M12 4v11M7.5 10.5 12 15l4.5-4.5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 19.5h14" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
  ok: '<circle cx="12" cy="12" r="9.2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="m7.8 12.3 2.8 2.8 5.6-5.8" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  alerta: '<path d="M12 3.5 2.8 19.5h18.4z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M12 9.5v4.5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/><circle cx="12" cy="16.8" r="1.1" fill="currentColor"/>',
  copiar: '<rect x="8.5" y="8.5" width="11" height="11" rx="2" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5" fill="none" stroke="currentColor" stroke-width="1.8"/>',
};

let tempoAviso;
function avisar(msg) {
  const el = $("#aviso");
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(tempoAviso);
  tempoAviso = setTimeout(() => (el.hidden = true), 2800);
}

function tamanho(b) {
  if (b < 1024 * 1024) return Math.max(1, Math.round(b / 1024)) + " KB";
  return (b / 1024 / 1024).toFixed(1).replace(".", ",") + " MB";
}

function baixar(blob, nome) {
  const url = URL.createObjectURL(blob);
  const a = h("a", { href: url, download: nome });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

const capitalizar = (s) => (s || "").toLowerCase().replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(De|Da|Do|Das|Dos|E)\b/g, (m) => m.toLowerCase());

function irPara(n) {
  for (let i = 1; i <= 4; i++) $("#etapa-" + i).hidden = i !== n;
  document.querySelectorAll(".etapas li").forEach((li) => {
    const e = Number(li.dataset.etapa);
    li.classList.toggle("ativa", e === n);
    li.classList.toggle("feita", e < n);
  });
  const alvo = $("#etapa-" + n);
  const topo = alvo.getBoundingClientRect().top;
  if (topo < 0 || topo > window.innerHeight * 0.6) alvo.scrollIntoView({ behavior: "smooth", block: "start" });
}

// ---------------------------------------------------------------------------------------------
// 1. tipo

document.querySelectorAll(".tipo").forEach((b) =>
  b.addEventListener("click", () => {
    const novo = b.dataset.tipo;
    if (estado.tipo !== novo) {
      estado.tipo = novo;
      estado.arquivos = {};
      for (const s of TIPOS[novo].slots) estado.arquivos[s.id] = [];
    }
    document.querySelectorAll(".tipo").forEach((x) => x.classList.toggle("escolhido", x === b));
    montarZonas();
    irPara(2);
  }),
);
$("#trocar-tipo").addEventListener("click", () => irPara(1));

// ---------------------------------------------------------------------------------------------
// 2. arquivos

window.addEventListener("dragover", (e) => e.preventDefault());
window.addEventListener("drop", (e) => e.preventDefault());

function montarZonas() {
  const t = TIPOS[estado.tipo];
  $("#ajuda-arquivos").textContent = t.ajuda;
  $("#zonas").replaceChildren(
    ...t.slots.map((s, i) => {
      const input = h("input", {
        type: "file",
        accept: "application/pdf,.pdf",
        multiple: true,
        "aria-label": "Escolher " + s.titulo,
        onchange: (e) => {
          adicionar(s.id, [...e.target.files]);
          e.target.value = "";
        },
      });
      const soltar = h(
        "div",
        { class: "soltar" },
        svg(ICONE.subir),
        h("strong", {}, "Arraste o PDF aqui"),
        " ou clique para escolher",
        h("small", {}, "Íntegra baixada do PJe, com a capa"),
        input,
      );
      soltar.addEventListener("dragenter", () => soltar.classList.add("arrastando"));
      soltar.addEventListener("dragleave", () => soltar.classList.remove("arrastando"));
      soltar.addEventListener("drop", (e) => {
        e.preventDefault();
        soltar.classList.remove("arrastando");
        adicionar(s.id, [...e.dataTransfer.files]);
      });
      return h(
        "div",
        { class: "zona" },
        h("h4", {}, t.slots.length > 1 ? h("span", { class: "num" }, String(i + 1)) : null, s.titulo),
        soltar,
        h("div", { class: "lista-arquivos", id: "lista-" + s.id }),
      );
    }),
  );
  for (const s of t.slots) listarArquivos(s.id);
  atualizarContinuar();
}

function listarArquivos(slot) {
  const lista = $("#lista-" + slot);
  if (!lista) return;
  lista.replaceChildren(
    ...estado.arquivos[slot].map((a, idx) => {
      const info =
        a.status === "lendo"
          ? `Lendo… página ${a.feitas || 0} de ${a.total || "?"}`
          : a.status === "erro"
            ? a.erro
            : `${a.paginas.length} páginas · ${tamanho(a.tamanho)}`;
      return h(
        "div",
        { class: "arquivo" },
        svg(ICONE.pdf),
        h(
          "div",
          {},
          h("div", { class: "nome" }, (estado.arquivos[slot].length > 1 ? `Parte ${idx + 1} · ` : "") + a.nome),
          h("div", { class: "info" + (a.status === "erro" ? " erro" : "") }, info),
          a.status === "lendo" ? h("div", { class: "barra" }, h("i", { id: "barra-" + a.id })) : null,
        ),
        h("button", { type: "button", class: "remover", title: "Tirar este arquivo", "aria-label": "Tirar " + a.nome, onclick: () => remover(slot, a.id) }, "×"),
      );
    }),
  );
}

function remover(slot, id) {
  const a = estado.arquivos[slot].find((x) => x.id === id);
  if (a) a.cancelado = true;
  estado.arquivos[slot] = estado.arquivos[slot].filter((x) => x.id !== id);
  listarArquivos(slot);
  atualizarContinuar();
}

let fila = Promise.resolve();
function adicionar(slot, files) {
  const pdfs = files.filter((f) => /\.pdf$/i.test(f.name) || f.type === "application/pdf");
  if (pdfs.length < files.length) avisar("Só arquivos PDF.");
  for (const f of pdfs) {
    const a = { id: "a" + ++estado.seq, nome: f.name, tamanho: f.size, file: f, status: "lendo", paginas: [], feitas: 0, total: 0 };
    estado.arquivos[slot].push(a);
    fila = fila.then(() => ler(slot, a));
  }
  listarArquivos(slot);
  atualizarContinuar();
}

async function ler(slot, a) {
  if (a.cancelado) return;
  try {
    const dados = new Uint8Array(await a.file.arrayBuffer());
    a.paginas = await extrairPdf(pdfjs, dados, {
      base: BASE,
      aoProgresso: (n, total) => {
        a.feitas = n;
        a.total = total;
        const barra = document.getElementById("barra-" + a.id);
        if (barra) barra.style.width = Math.round((n / total) * 100) + "%";
        if (barra && (n === 1 || n % 25 === 0)) barra.parentElement.previousElementSibling.textContent = `Lendo… página ${n} de ${total}`;
      },
    });
    a.status = "pronto";
  } catch (e) {
    a.status = "erro";
    a.erro = e && e.name === "PasswordException" ? "PDF protegido por senha." : "Não consegui abrir este PDF.";
    console.error(e);
  }
  listarArquivos(slot);
  atualizarContinuar();
}

function atualizarContinuar() {
  const todos = Object.values(estado.arquivos).flat();
  const lendo = todos.some((a) => a.status === "lendo");
  const b = $("#ir-conferencia");
  b.disabled = lendo || !todos.some((a) => a.status === "pronto");
  b.textContent = lendo ? "Lendo as íntegras…" : "Continuar";
}

$("#ir-conferencia").addEventListener("click", () => {
  const t = TIPOS[estado.tipo];
  estado.docs = t.slots
    .map((s) => {
      const arqs = estado.arquivos[s.id].filter((a) => a.status === "pronto");
      if (!arqs.length) return null;
      return { slot: s.id, titulo: s.titulo, curto: s.curto, arqs, ids: arqs.map((a) => a.id).join(","), capa: A.lerCapa(arqs[0].paginas), paginas: arqs.flatMap((a) => a.paginas) };
    })
    .filter(Boolean);
  const assinatura = estado.docs.map((d) => d.ids).join("|");
  if (estado.pessoasDe !== assinatura) {
    const manuais = estado.pessoas.filter((p) => p.origem === "manual");
    estado.pessoas = A.pessoasDosAutos(estado.docs);
    for (const p of estado.pessoas) if (p.tipo === "ente") p.ativo = true;
    estado.pessoas.push(...manuais);
    estado.pessoasDe = assinatura;
    estado.ignorados = new Set();
  }
  montarConferencia();
  irPara(3);
});
$("#voltar-arquivos").addEventListener("click", () => irPara(2));

// ---------------------------------------------------------------------------------------------
// 3. iniciais

function rotuloDoProcesso() {
  const [d1, d2] = estado.docs;
  if (!d1) return "";
  const classe = d1.capa.classe ? capitalizar(d1.capa.classe) : TIPOS[estado.tipo].nome;
  let s = `${classe} nº ${d1.capa.numero || "(número não lido na capa)"}`;
  if (estado.tipo === "agi") {
    const origem = (d2 && d2.capa.numero) || d1.capa.referencia;
    if (origem && origem !== d1.capa.numero) s += ` · processo de origem nº ${origem}`;
  }
  return s;
}

function montarConferencia() {
  $("#resumo-processo").replaceChildren(
    ...estado.docs.map((d) => {
      const sig = d.capa.sigilo || "";
      const publico = /^0\b|p[úu]blico/i.test(sig);
      return h(
        "div",
        {},
        h("b", {}, d.curto + ": "),
        d.capa.classe ? capitalizar(d.capa.classe) + " " : "",
        d.capa.numero || "(número não lido na capa)",
        " ",
        sig ? h("span", { class: "etiqueta " + (publico ? "publico" : "sigilo") }, publico ? "Público na capa" : "Segredo de justiça") : null,
      );
    }),
  );
  montarTabela();
  $("#lista-categorias").replaceChildren(
    ...A.CATEGORIAS.map((c) =>
      h(
        "label",
        {},
        h("input", {
          type: "checkbox",
          checked: estado.categorias.has(c.id),
          onchange: (e) => (e.target.checked ? estado.categorias.add(c.id) : estado.categorias.delete(c.id)),
        }),
        c.rotulo,
      ),
    ),
  );
}

function montarTabela() {
  const alvo = $("#tabela-pessoas");
  if (!estado.pessoas.length) {
    alvo.replaceChildren(h("div", { class: "vazio" }, "Não achei a lista de partes na capa do PJe. Escreva abaixo o nome completo de cada parte."));
    return;
  }
  const linhas = estado.pessoas.map((p) => {
    const tipo = p.origem === "manual" ? "manual" : p.tipo;
    const tr = h(
      "tr",
      { class: p.ativo ? "" : "desligada" },
      h(
        "td",
        {},
        h("input", {
          type: "checkbox",
          checked: p.ativo,
          "aria-label": "Incluir " + p.nome + " no comando",
          onchange: (e) => {
            p.ativo = e.target.checked;
            tr.classList.toggle("desligada", !p.ativo);
            avisarColisoes();
          },
        }),
      ),
      h(
        "td",
        {},
        h("div", { class: "nome-pessoa" }, p.nome),
        h("div", { class: "papel" }, p.papeis.length ? p.papeis.join(" · ") : "Acrescentado por você"),
        p.achados && p.achados.length
          ? h(
              "div",
              { class: "achados" },
              "Na capa está só em iniciais. Nome por extenso achado no texto (também vira as iniciais):",
              p.achados.map((a) =>
                h("label", {}, h("input", { type: "checkbox", checked: a.ativo, onchange: (e) => (a.ativo = e.target.checked) }), `${a.nome} (${a.n}×)`),
              ),
            )
          : null,
      ),
      h(
        "td",
        {},
        p.tipo === "ente"
          ? h("span", { class: "por-extenso" }, "por extenso")
          : h("input", {
              class: "rotulo-input",
              value: p.rotulo,
              "aria-label": "Iniciais de " + p.nome,
              oninput: (e) => {
                p.rotulo = e.target.value;
                avisarColisoes();
              },
              onblur: (e) => {
                if (!e.target.value.trim()) e.target.value = p.rotulo = A.iniciais(p.nome);
              },
            }),
      ),
      h("td", {}, h("span", { class: "selo-tipo " + tipo }, NOMES_TIPO[tipo] || tipo)),
    );
    return tr;
  });
  alvo.replaceChildren(
    h(
      "table",
      { class: "tabela" },
      h("thead", {}, h("tr", {}, h("th", {}, "No comando"), h("th", {}, "Nome nos autos"), h("th", {}, "Na minuta"), h("th", {}, "Tipo"))),
      h("tbody", {}, linhas),
    ),
    h("p", { class: "papel", id: "colisoes" }),
  );
  avisarColisoes();
}

function avisarColisoes() {
  const el = $("#colisoes");
  if (!el) return;
  const por = new Map();
  for (const p of estado.pessoas) {
    if (!p.ativo || p.tipo === "ente") continue;
    const k = p.rotulo.trim();
    por.set(k, [...(por.get(k) || []), p]);
  }
  const rep = [...por.entries()].filter(([, l]) => l.length > 1);
  el.textContent = rep.length
    ? "Atenção: " + rep.map(([k, l]) => `${l.length} pessoas ficaram como “${k}”`).join("; ") + ". Se quiser diferenciá-las, ajuste as iniciais."
    : "";
}

$("#acrescentar").addEventListener("click", () => {
  const nomes = $("#novo-nome")
    .value.split(/\n|;/)
    .map((s) => s.trim())
    .filter((s) => A.palavras(s).length);
  for (const n of nomes) {
    if (estado.pessoas.some((p) => A.chave(p.nome) === A.chave(n))) continue;
    estado.pessoas.push(A.novaPessoa(n, "m" + ++estado.seq));
  }
  $("#novo-nome").value = "";
  if (nomes.length) {
    montarTabela();
    avisar(nomes.length > 1 ? "Nomes acrescentados." : "Nome acrescentado.");
  }
});

$("#gerar").addEventListener("click", () => {
  gerar();
  irPara(4);
});
$("#voltar-conferencia").addEventListener("click", () => irPara(3));

// ---------------------------------------------------------------------------------------------
// 4. PDF

function dadosComando() {
  const agora = new Date();
  const ordem = { pf: 0, pj: 0, manual: 1, ente: 2, advogado: 3, auxiliar: 3 };
  const linhas = estado.pessoas
    .filter((p) => p.ativo)
    .sort((a, b) => (ordem[a.origem === "manual" ? "manual" : a.tipo] ?? 1) - (ordem[b.origem === "manual" ? "manual" : b.tipo] ?? 1))
    .map((p) => ({
      papel: p.papeis.length ? p.papeis.join(" / ") : "OUTRA PESSOA",
      nome: p.nome,
      extenso: (p.achados || []).filter((a) => a.ativo).map((a) => a.nome),
      minuta: p.tipo === "ente" ? "por extenso" : p.rotulo.trim() || A.iniciais(p.nome),
    }));
  const sigilo = (estado.docs.find((d) => d.capa.sigilo) || { capa: {} }).capa.sigilo || "";
  return {
    processo: rotuloDoProcesso(),
    sigilo,
    linhas,
    data: agora.toLocaleDateString("pt-BR"),
  };
}

// Versão anonimizada de cada íntegra + conferência
function gerar() {
  for (const p of estado.pessoas) {
    p.apelidos = (p.achados || []).filter((a) => a.ativo).map((a) => a.nome);
    p.forcados = p.forcados || [];
  }
  const secoes = estado.docs.map((d) => {
    const r = A.anonimizarPaginas(
      d.paginas.map((p) => p.texto),
      estado.pessoas,
      estado.categorias,
    );
    const total = d.paginas.length;
    return {
      titulo: d.titulo,
      paginas: r.paginas.map((texto, i) => ({ n: i + 1, total, texto, vazia: d.paginas[i].vazia })),
      nomes: Object.values(r.porPessoa).reduce((x, y) => x + y, 0),
      dados: Object.entries(r.cont).reduce((x, [k, v]) => x + (k === "links" ? 0 : v), 0),
    };
  });
  const vest = A.vestigios(
    secoes.flatMap((s) => s.paginas.map((p) => p.texto)),
    estado.pessoas,
  );
  estado.resultado = { secoes, vest };
  montarResultado();
}

function resumoParteI() {
  const cats = A.CATEGORIAS.filter((c) => estado.categorias.has(c.id)).map((c) => c.resumo);
  return (
    "Texto extraído da íntegra, com as partes pelas iniciais" +
    (cats.length ? ` e omitidos: ${cats.join("; ")}` : "") +
    ". Páginas que são só imagem não têm texto aqui: estão na Parte II, com a mesma numeração."
  );
}

function nomeSaida() {
  const num = (estado.docs[0] && estado.docs[0].capa.numero) || "processo";
  return `${num} - comando, versão anonimizada e cópia integral.pdf`;
}

function montarResultado() {
  const dados = dadosComando();
  const { secoes } = estado.resultado;
  const arqs = estado.docs.flatMap((d) => d.arqs);
  const paginas = arqs.reduce((x, a) => x + a.paginas.length, 0);
  const bytes = arqs.reduce((x, a) => x + a.tamanho, 0);
  const botao = h("button", { type: "button", class: "botao ouro grande" }, svg(ICONE.baixar), "Baixar o PDF");
  botao.addEventListener("click", () => baixarUnico(dados, botao));
  $("#downloads").replaceChildren(
    h(
      "div",
      { class: "download unico" },
      h(
        "div",
        { class: "qual" },
        h("b", {}, "Um PDF só, com as três partes"),
        h(
          "ol",
          { class: "partes-pdf" },
          h("li", {}, "Comando interno: iniciais na minuta; ementa sem elementos de identificação"),
          h("li", {}, `Parte I · versão anonimizada do texto (${secoes.reduce((x, s) => x + s.nomes, 0)} nomes trocados, ${secoes.reduce((x, s) => x + s.dados, 0)} dados omitidos)`),
          h("li", {}, `Parte II · cópia integral, com fotos e documentos: ${secoes.map((s) => s.titulo.toLowerCase()).join(" + ")} (${paginas} páginas, ${tamanho(bytes)})`),
        ),
      ),
      h("div", { class: "botoes" }, botao),
    ),
  );
  montarConferenciaFinal();
  $("#previa").replaceChildren(
    h("h4", { class: "titulo-etapa" }, "Página de comando"),
    previaComando(dados),
    h(
      "div",
      { class: "acoes" },
      h(
        "button",
        {
          type: "button",
          class: "botao secundario",
          onclick: async () => {
            try {
              await navigator.clipboard.writeText(textoComando(dados));
              avisar("Texto do comando copiado.");
            } catch {
              avisar("Não consegui copiar.");
            }
          },
        },
        svg(ICONE.copiar),
        "Copiar o texto do comando",
      ),
    ),
  );
}

async function baixarUnico(dados, botao) {
  if (!window.PDFLib) return avisar("O gerador de PDF ainda está carregando. Tente de novo.");
  const original = [...botao.childNodes];
  botao.disabled = true;
  botao.textContent = "Montando o PDF…";
  await new Promise((r) => setTimeout(r, 30));
  try {
    const arquivos = [];
    for (const d of estado.docs) for (const a of d.arqs) arquivos.push({ bytes: await a.file.arrayBuffer() });
    const anon = { resumo: resumoParteI(), secoes: estado.resultado.secoes };
    const integrais = estado.docs.map((d) => ({ titulo: d.titulo, total: d.paginas.length }));
    const pdf = await montarSaida(window.PDFLib, arquivos, dados, anon, integrais);
    baixar(new Blob([pdf], { type: "application/pdf" }), nomeSaida());
  } catch (e) {
    console.error(e);
    avisar("Não consegui montar o PDF. Se o arquivo tiver senha, baixe-o de novo do PJe.");
  }
  botao.disabled = false;
  botao.replaceChildren(...original);
}

function montarConferenciaFinal() {
  const alvo = $("#conferencia-final");
  const lista = estado.resultado.vest.filter((g) => !estado.ignorados.has(g.chave));
  if (!lista.length) {
    alvo.replaceChildren(
      h("div", { class: "painel ok" }, h("h4", {}, svg(ICONE.ok), "Versão anonimizada sem pendências"), h("p", {}, "Nenhuma palavra dos nomes trocados ficou no texto da Parte I.")),
    );
    return;
  }
  const mostrar = lista.slice(0, 6);
  const resto = lista.slice(6);
  alvo.replaceChildren(
    h(
      "div",
      { class: "painel atencao" },
      h("h4", {}, svg(ICONE.alerta), "Confira antes de baixar"),
      h("p", {}, "Na versão anonimizada ainda aparecem palavras dos nomes trocados. Costuma ser um familiar com o mesmo sobrenome (troque) ou alguém sem relação, como um servidor (mantenha)."),
      mostrar.map(vestigioEl),
      resto.length ? h("details", { class: "mais-vestigios" }, h("summary", {}, `Mais ${resto.length} ${resto.length === 1 ? "trecho" : "trechos"}`), resto.map(vestigioEl)) : null,
    ),
  );
}

function vestigioEl(g) {
  const ini = A.iniciais(g.nome);
  const existente = estado.pessoas.find((p) => p.ativo && p.tipo !== "ente" && p.rotulo.replace(/\s/g, "") === ini.replace(/\s/g, ""));
  const acao = g.unica
    ? h("button", { type: "button", class: "mini forte", onclick: () => ocultarPalavra(g) }, `Trocar por ${g.rotulo} em todo o texto`)
    : h("button", { type: "button", class: "mini forte", onclick: () => trocarNome(g, existente) }, `Trocar por ${existente ? existente.rotulo : ini}`);
  const manter = h(
    "button",
    {
      type: "button",
      class: "mini",
      onclick: () => {
        estado.ignorados.add(g.chave);
        montarConferenciaFinal();
      },
    },
    "Manter",
  );
  return h(
    "div",
    { class: "vestigio" },
    h("div", { class: "qual" }, h("b", {}, g.nome), ` · ${g.n} ${g.n === 1 ? "vez" : "vezes"}`, g.unica ? ` · palavra do nome de ${g.rotulo}` : ` · contém “${g.palavra}”, do nome de ${g.rotulo}`),
    h("div", { class: "botoes" }, acao, manter),
    h("div", { class: "ctx" }, g.trecho.antes, h("mark", {}, g.trecho.nome), g.trecho.depois),
  );
}

function ocultarPalavra(g) {
  const p = estado.pessoas.find((x) => x.id === g.pessoaId);
  if (!p) return;
  p.forcados = p.forcados || [];
  if (!p.forcados.includes(g.palavraChave)) p.forcados.push(g.palavraChave);
  gerar();
  avisar(`“${g.palavra}” trocado por ${p.rotulo}.`);
}

function trocarNome(g, existente) {
  if (existente) {
    existente.achados = existente.achados || [];
    existente.achados.push({ nome: g.nome, n: g.n, ativo: true });
  } else {
    estado.pessoas.push(A.novaPessoa(g.nome, "m" + ++estado.seq));
  }
  gerar();
  avisar(`“${g.nome}” trocado por ${existente ? existente.rotulo : A.iniciais(g.nome)}.`);
}

function previaComando(d) {
  return h(
    "div",
    { class: "folha-comando", "aria-label": "Prévia da página de comando" },
    h("div", { class: "fc-faixa" }, h("small", {}, "COMANDO INTERNO DO GABINETE · NÃO INTEGRA OS AUTOS"), h("strong", {}, "Processo em segredo de justiça")),
    h(
      "div",
      { class: "fc-corpo" },
      h("p", { class: "fc-processo" }, d.processo),
      d.sigilo ? h("p", { class: "fc-sigilo" }, "Capa do PJe: Nível de Sigilo " + d.sigilo) : null,
      h("p", { class: "fc-partes" }, REGRA_PARTES),
      h("h5", {}, "1. Na minuta, as partes aparecem SOMENTE pelas iniciais."),
      h("p", {}, REGRA_INICIAIS),
      d.linhas.map((l) =>
        h(
          "div",
          { class: "fc-parte" },
          h("small", {}, l.papel),
          h("div", {}, "Nome nos autos: ", l.nome, l.extenso.length ? ` (nos autos também: ${l.extenso.join("; ")})` : ""),
          h("div", {}, "Na minuta: ", h("b", {}, l.minuta)),
        ),
      ),
      h("h5", {}, "2. Na ementa, nenhum outro elemento que permita identificar as partes."),
      h("p", {}, REGRA_EMENTA),
      h(
        "p",
        { class: "fc-fecho" },
        `Esta página não integra os autos e não deve ser citada. Inserida em ${d.data} pela plataforma do Gabinete do Des. Firmo.`,
      ),
    ),
  );
}

$("#novo-processo").addEventListener("click", () => {
  estado.tipo = null;
  estado.arquivos = {};
  estado.pessoas = [];
  estado.pessoasDe = "";
  estado.docs = [];
  estado.resultado = null;
  estado.ignorados = new Set();
  for (const id of ["#zonas", "#tabela-pessoas", "#previa", "#downloads", "#conferencia-final"]) $(id).replaceChildren();
  document.querySelectorAll(".tipo").forEach((x) => x.classList.remove("escolhido"));
  irPara(1);
});
