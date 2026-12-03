// Núcleo da anonimização. Não usa o DOM: roda no navegador e no Node (testes).
// Nada aqui envia dados para lugar nenhum.

export const PARTICULAS = new Set(["de", "da", "do", "das", "dos", "e", "d", "di", "del", "du", "der", "van", "von"]);
const CONECTORES = new Set(["de", "da", "do", "das", "dos", "d", "di", "del", "du", "der", "van", "von"]);

// Palavras que, sozinhas, não identificam ninguém (não são trocadas isoladamente).
export const GENERICAS = new Set([
  "ltda", "eireli", "me", "epp", "sa", "cia", "companhia", "sociedade", "empresa", "banco", "comercio", "servicos",
  "industria", "brasil", "brasileira", "nacional", "associacao", "instituto", "condominio", "edificio", "residencial",
  "administradora", "construtora", "incorporadora", "seguros", "seguradora", "participacoes", "holding", "grupo",
  "filho", "filha", "junior", "neto", "neta", "sobrinho", "distrito", "federal", "ministerio", "publico", "defensoria",
  "uniao", "estado", "municipio", "bloco", "quadra", "lote", "conjunto", "veiculos", "veiculo", "credito",
  "financiamento", "investimento", "convencao", "outros", "outras", "territorios", "interessado", "interessados",
  "terceiro", "terceiros", "santa", "santo", "sao", "maria", "jose", "joao", "ana", "antonio", "francisco",
]);
// "maria", "josé" etc. são comuns demais para trocar sozinhos ("Lei Maria da Penha", "Santa Maria");
// o nome completo e as combinações com sobrenome continuam sendo trocados.

const LETRAS = "A-Za-zÀ-ÖØ-öø-ÿ";
const PAL_RE = new RegExp(`[${LETRAS}]+(?:['’][${LETRAS}]+)*`, "g");
const MAIUSC_RE = /^[A-ZÀ-ÖØ-Þ]/;
export const CNJ_RE = /\d{7}-\d{2}\.\d{4}\.\d\.\d{2}\.\d{4}/;

export function semAcento(s) {
  return String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "");
}
export function chave(s) {
  return semAcento(s).toLowerCase().replace(/\s+/g, " ").trim();
}
export function palavras(s) {
  return String(s ?? "").match(PAL_RE) || [];
}
// "Maria da Silva Santos" -> "M. S. S." (mesma regra do montador do gabinete)
export function iniciais(nome) {
  return palavras(nome)
    .filter((p) => !PARTICULAS.has(chave(p)))
    .map((p) => p.charAt(0).toUpperCase() + ".")
    .join(" ");
}

// ---------------------------------------------------------------------------------------------
// Capa do PJe

const ADV_RE = /^(ADVOGAD|PROCURADOR|DEFENSOR|SOCIEDADE DE ADVOGADOS|ESTAGI)/i;
const ENTE_RE = new RegExp(
  "distrito federal|\\buni[ãa]o\\b|munic[íi]pio d|\\bestado d[aeo]s?\\b|minist[ée]rio p[úu]blico|defensoria p[úu]blica|" +
    "instituto nacional do seguro social|\\binss\\b|procuradoria|fazenda p[úu]blica|\\bdetran\\b|autarquia|" +
    "funda[çc][ãa]o p[úu]blica|tribunal de justi|ju[íi]zo d",
  "i",
);
const PJ_RE = new RegExp(
  "\\b(ltda|s\\.?\\s?/?a\\.?|eireli|epp|me|cia|companhia|banco|condom[íi]nio|associa[çc][ãa]o|instituto|sociedade|" +
    "empresa|com[ée]rcio|servi[çc]os|ind[úu]stria|seguros?|seguradora|cooperativa|funda[çc][ãa]o|conven[çc][ãa]o|" +
    "participa[çc][õo]es|holding|grupo|administradora|construtora|incorporadora)\\b",
  "i",
);
const CAB_PARTES_RE = /^(partes|advogados|procurador\/terceiro vinculado|polo (ativo|passivo)|outros (participantes|interessados)|terceiros?( interessados?)?|interessados?)$/;
const TOPO_RE = /^(tribunal de justi|pje - processo judicial|poder judici|\d{2}\/\d{2}\/\d{4}$)/i;

function juntarItens(itens) {
  let out = "";
  for (const it of itens) {
    const s = it.s;
    if (out && !/\s$/.test(out) && !/^\s/.test(s)) out += " ";
    out += s;
  }
  return out.replace(/\s+/g, " ").trim();
}

const AUX_RE = /^(PERIT|ASSISTENTE T[ÉE]CNIC|LEILOEIR|ADMINISTRADOR JUDICIAL|TRADUTOR|INT[ÉE]RPRETE|CONTADOR)/i;

export function tipoDaParte(nome, papel) {
  if (ADV_RE.test(papel)) return "advogado";
  if (AUX_RE.test(papel)) return "auxiliar";
  if (ENTE_RE.test(nome)) return "ente";
  if (PJ_RE.test(nome)) return "pj";
  return "pf";
}

// Lista de partes da capa: [{nome, papel}]. Os itens vêm na ordem em que o PDF os escreve (célula a célula).
export function partesDaCapa(paginas) {
  const sel = [];
  let dentro = false;
  let fim = false;
  for (let pi = 0; pi < Math.min(3, paginas.length) && !fim; pi++) {
    const itens = paginas[pi].itens;
    if (!itens) continue;
    for (const it of itens) {
      const t = it.s.trim();
      if (!dentro) {
        if (t === "Partes") dentro = true;
        continue;
      }
      if (t === "Documentos") {
        fim = true;
        break;
      }
      if (!t || CAB_PARTES_RE.test(chave(t)) || TOPO_RE.test(t)) continue;
      sel.push(it);
    }
  }
  const texto = juntarItens(sel);
  const pares = [];
  for (const m of texto.matchAll(/([^()]*?)\s*\(([A-ZÀ-ÖØ-Þ][A-ZÀ-ÖØ-Þ .\/-]*)\)/g)) {
    const nome = m[1].replace(/^[\s,;.-]+/, "").trim();
    const papel = m[2].replace(/\s+/g, " ").trim();
    if (!nome) {
      // "BANCO X (EM LIQUIDAÇÃO) (AGRAVADO)": o primeiro parêntese faz parte do nome
      const ult = pares[pares.length - 1];
      if (ult) {
        ult.nome += ` (${ult.papel})`;
        ult.papel = papel;
      }
      continue;
    }
    pares.push({ nome: nome.replace(/\s+/g, " "), papel });
  }
  return pares;
}

export function lerCapa(paginas) {
  const t = paginas.length ? paginas[0].texto : "";
  const campo = (rot) => {
    const m = t.match(new RegExp("^\\s*" + rot + "\\s*:?[ \\t]*(.+)$", "mi"));
    return m ? m[1].trim() : "";
  };
  const num = (campo("Número:") .match(CNJ_RE) || t.match(CNJ_RE) || [""])[0];
  return {
    numero: num,
    classe: campo("Classe:"),
    orgao: campo("Órgão julgador:"),
    referencia: (campo("Processo referência:").match(CNJ_RE) || [""])[0],
    sigilo: campo("Nível de Sigilo:"),
    partes: partesDaCapa(paginas),
  };
}

// ---------------------------------------------------------------------------------------------
// Dados pessoais (padrões)

const UF = "AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO";
const NUM = "(?:n[º°o.]*|nº|n\\.º)?\\s*:?\\s*";

export const CATEGORIAS = [
  { id: "documentos", rotulo: "CPF, CNPJ, RG e CNH", resumo: "CPF, CNPJ, RG e CNH", padrao: true },
  { id: "enderecos", rotulo: "Endereços e CEP", resumo: "endereços e CEP", padrao: true },
  { id: "contatos", rotulo: "Telefones e e-mails", resumo: "telefones e e-mails", padrao: true },
  { id: "bancarios", rotulo: "Dados bancários", resumo: "dados bancários", padrao: true },
];

function sub(texto, re, rep, cont, cat) {
  return texto.replace(re, (...a) => {
    const r = typeof rep === "function" ? rep(...a) : rep.replace(/\$(\d)/g, (_, n) => a[Number(n)] ?? "");
    if (r !== a[0]) cont[cat] = (cont[cat] || 0) + 1;
    return r;
  });
}

const END_FORTE = "Rua|Avenida|Av\\.|Alameda|Travessa|Rodovia|Estrada|Praça";
const END_FRACO =
  "Quadra|Qd\\.?|QD|Conjunto|Conj\\.|Chácara|Condomínio|Cond\\.|Setor|Residencial|Loteamento|Colônia Agrícola|Núcleo Rural|" +
  "SQN|SQS|SQSW|SQNW|SHIS|SHIN|SHCS|SHCN|SCLN|SCLS|CLN|CLS|CRS|CRN|EQN|EQS|SHN|SHS|SMDB|SMPW|SHTN|SHVP|SHA|SCIA|SIA|" +
  "SIG|SOF|SAAN|SAIN|SGAN|SGAS|SEPN|SEPS|SCN|SCS|SBN|SBS|SAS|SAUS|SAUN|SMAS|SMHN|SMHS|ADE|QI|QL|QS|QR|QE|QN[A-Z]|" +
  "QSA|QSB|QSC|QSD|QSE|QSF|QOF|QMS|QMSW|CSB|CSA|CSC|CSD|CSE|CSF|CSG|CNA|CNB|CNC|CND|CNF|CNG|CNM|AE";
const END_RE = new RegExp(`(?<![\\p{L}])(?:(${END_FORTE})|(${END_FRACO}))(?=[\\s.,º°\\d])`, "gu");
const END_CTX_RE =
  /(resident[e]s?(?: e domiciliad[oa]s?)?|domiciliad[oa]s?|com endere[çc]o|endere[çc]o(?: residencial| comercial)?|sediad[oa]|com sede|estabelecid[oa]|reside[m]?|mora[m]?)\s*(?:na|no|em|à|ao|:)?\s*$/i;
const PAL_ENDERECO = new Set(
  ("n no nº n° numero número casa cs lote lt bloco bl apartamento apto ap apt conjunto conj cj quadra qd sala sl loja lj " +
    "andar cep bairro setor km s/n sn edificio edifício ed torre modulo módulo chacara chácara rua avenida av area área " +
    "trecho condominio condomínio residencial comercial fundos terreo térreo unidade gleba nucleo núcleo colonia colônia " +
    "via parque jardim vila subsolo box garagem rural zona sobrado entrada lado").split(" "),
);

// Até onde vai um endereço que começa em `ini`.
function fimEndereco(texto, ini) {
  const max = Math.min(texto.length, ini + 220);
  const trecho = texto.slice(ini, max);
  let fim = trecho.length;
  const cep = trecho.match(/CEP\s*:?\s*n?[º°]?\s*\d{2}\.?\d{3}-?\d{3}/i);
  if (cep) fim = Math.min(fim, cep.index + cep[0].length);
  const uf = trecho.match(new RegExp(`(?:\\/\\s?|\\s[-–]\\s?|-)(?:${UF})\\b`));
  if (uf) {
    let f = uf.index + uf[0].length;
    const depois = trecho.slice(f, f + 30).match(/^[\s,.-]*CEP\s*:?\s*n?[º°]?\s*\d{2}\.?\d{3}-?\d{3}/i);
    if (depois) f += depois[0].length;
    fim = Math.min(fim, f);
  }
  const paradas = [
    /;/,
    /\n[ \t]*\n/,
    /\.\s+(?=[A-ZÀ-Ú][a-zà-ú]{3,})/,
    /\s[-–]\s(?=[a-zà-ú])/,
    /\(/,
  ];
  for (const re of paradas) {
    const m = trecho.slice(0, fim).match(re);
    if (m && m.index > 2) fim = Math.min(fim, m.index);
  }
  // vírgula seguida de palavra minúscula que não é de endereço: acabou
  const virg = /,\s*([a-zà-ú][\wà-ú\/º°.]*)/g;
  let v;
  while ((v = virg.exec(trecho)) && v.index < fim) {
    const w = v[1].replace(/\.$/, "").toLowerCase();
    if (!PAL_ENDERECO.has(w)) {
      fim = v.index;
      break;
    }
  }
  return ini + trecho.slice(0, fim).replace(/[\s,.;:-]+$/, "").length;
}

function trocarEnderecos(texto, cont) {
  const trocas = [];
  let m;
  END_RE.lastIndex = 0;
  while ((m = END_RE.exec(texto))) {
    if (trocas.length && m.index < trocas[trocas.length - 1][1]) continue;
    const antes = texto.slice(Math.max(0, m.index - 70), m.index);
    const forte = !!m[1];
    const temNumero = /\d/.test(texto.slice(m.index + m[0].length, m.index + m[0].length + 16));
    if (!forte && !temNumero && !END_CTX_RE.test(antes)) continue;
    const fim = fimEndereco(texto, m.index);
    if (fim - m.index > m[0].length + 2) trocas.push([m.index, fim]);
  }
  // "residente e domiciliada em Ceilândia/DF" (sem palavra-chave de logradouro)
  const ctx = /(resident[e]s?(?: e domiciliad[oa]s?)?|domiciliad[oa]s?|com endere[çc]o(?: residencial| comercial)?|sediad[oa]|com sede)\s*(?:na|no|em|à|ao|:)\s*(?=[A-ZÀ-Ú\d])/gi;
  while ((m = ctx.exec(texto))) {
    const ini = m.index + m[0].length;
    if (trocas.some(([a, b]) => ini >= a && ini < b)) continue;
    const fim = fimEndereco(texto, ini);
    if (fim - ini > 3) trocas.push([ini, fim]);
  }
  trocas.sort((a, b) => a[0] - b[0]);
  let out = "";
  let pos = 0;
  for (const [a, b] of trocas) {
    if (a < pos) continue;
    out += texto.slice(pos, a) + "[endereço omitido]";
    pos = b;
    cont.enderecos = (cont.enderecos || 0) + 1;
  }
  return out + texto.slice(pos);
}

function trocarPadroes(texto, cats, cont) {
  let t = texto;
  // Sempre: link de validação do PJe e CPF de quem gerou a íntegra
  t = sub(t, /https?:\/\/pje[^\s]*(?:\s*listView\.seam\?x=\S+)?/gi, "[link de validação omitido]", cont, "links");
  t = sub(t, /(Este documento foi gerado pelo usu[áa]rio\s+)[\d.*-]{11,14}/gi, "$1[CPF omitido]", cont, "documentos");
  t = sub(t, /\b\d{3}\.\*{3}\.\*{3}-\d{2}\b/g, "[CPF omitido]", cont, "documentos");

  if (cats.has("contatos")) {
    t = sub(t, /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, "[e-mail omitido]", cont, "contatos");
  }
  if (cats.has("documentos")) {
    t = sub(t, /\b\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}\b/g, "[CNPJ omitido]", cont, "documentos");
    t = sub(t, new RegExp(`(CNPJ(?:\\/MF)?\\s*${NUM})\\d{14}\\b`, "g"), "$1[omitido]", cont, "documentos");
    t = sub(t, /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, "[CPF omitido]", cont, "documentos");
    t = sub(t, new RegExp(`(CPF(?:\\/MF)?\\s*${NUM})\\d{11}\\b`, "g"), "$1[omitido]", cont, "documentos");
    t = sub(
      t,
      new RegExp(
        `(\\bR\\.?G\\.?|\\bC\\.I\\.|[Cc]arteira de [Ii]dentidade|[Cc][ée]dula de [Ii]dentidade|\\b[Ii]dentidade)(\\s*${NUM})` +
          `(\\d[\\d.\\-]{3,}[\\dXx])(\\s*[-–\\/,]?\\s*(?:SSP|SESP|PCDF|SDS|IFP|DETRAN|SSPDS|PC)\\s*[\\/-]?\\s*(?:${UF}))?`,
        "g",
      ),
      "$1$2[omitido]",
      cont,
      "documentos",
    );
    t = sub(t, new RegExp(`(\\bCNH\\b|[Cc]arteira [Nn]acional de [Hh]abilita[çc][ãa]o)(\\s*${NUM})\\d{9,11}\\b`, "g"), "$1$2[omitido]", cont, "documentos");
  }
  if (cats.has("contatos")) {
    t = sub(
      t,
      /(?:\+?55\s*)?(?:\(\s*\d{2}\s*\)\s*|\b\d{2}\s+)?\b9?\s?\d{4}-\d{4}\b/g,
      (m) => (/^\s*(19|20)\d{2}-(19|20)\d{2}\s*$/.test(m) ? m : "[telefone omitido]"),
      cont,
      "contatos",
    );
    t = sub(t, /((?:tel(?:efone)?|cel(?:ular)?|fone|whats(?:app)?)[^\d\n]{0,15})\d{10,11}\b/gi, "$1[telefone omitido]", cont, "contatos");
  }
  if (cats.has("enderecos")) {
    t = trocarEnderecos(t, cont);
    t = sub(t, /\b(CEP\s*:?\s*n?[º°]?\s*)?\d{2}\.?\d{3}-\d{3}\b/g, "[CEP omitido]", cont, "enderecos");
  }
  if (cats.has("bancarios")) {
    t = sub(t, new RegExp(`((?:\\b[Aa]g[êe]ncia|\\bAG\\.?|\\b[Aa]g\\.)\\s*${NUM})\\d{3,5}(?:-[\\dxX])?\\b`, "g"), "$1[omitido]", cont, "bancarios");
    t = sub(
      t,
      new RegExp(`((?:\\b[Cc]onta(?:[- ]corrente| poupan[çc]a| sal[áa]rio)?|\\b[Cc]\\/[Cc]|\\bC\\.C\\.)\\s*${NUM})\\d[\\d.]{3,}(?:-[\\dxX])?`, "g"),
      "$1[omitido]",
      cont,
      "bancarios",
    );
    t = sub(t, /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, "[chave Pix omitida]", cont, "bancarios");
  }
  return t;
}

// ---------------------------------------------------------------------------------------------
// Nomes

const VARIANTES = {
  a: "aáàâãä", e: "eéèêë", i: "iíìîï", o: "oóòôõö", u: "uúùûü", c: "cç", n: "nñ", y: "yý",
};
function rxPalavra(p) {
  let r = "";
  for (const ch of semAcento(p).toLowerCase()) {
    if (VARIANTES[ch]) r += "[" + VARIANTES[ch] + "]";
    else if (ch === "'" || ch === "’") r += "['’]";
    else r += ch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }
  return r;
}
const SEP = "[\\s.,'’/\\-]+";

function regexNomeCompleto(nome) {
  const pal = palavras(nome);
  const sig = pal.filter((p) => !PARTICULAS.has(chave(p)));
  if (!sig.length) return null;
  if (sig.length === 1 && (chave(sig[0]).length < 4 || GENERICAS.has(chave(sig[0])))) return null;
  let r = "";
  pal.forEach((p, i) => {
    const w = rxPalavra(p);
    if (i === 0) r += w;
    else if (PARTICULAS.has(chave(p))) r += `(?:${SEP}${w})?`;
    else r += SEP + w;
  });
  return new RegExp(`(?<![\\p{L}\\d])${r}(?![\\p{L}\\d])`, "giu");
}

function regexPalavra(k) {
  return new RegExp(`(?<![\\p{L}\\d])${rxPalavra(k)}(?![\\p{L}\\d])`, "giu");
}

// Nome que já está em iniciais na capa ("P. H. S. T."): só letras soltas.
export function soIniciais(nome) {
  const sig = palavras(nome).filter((w) => !PARTICULAS.has(chave(w)));
  return sig.length > 0 && sig.every((w) => w.length === 1);
}

// Prepara as pessoas ativas: [{id, nome, rotulo, tipo, apelidos: [nome], forcados: [chave]}]
export function prepararPessoas(pessoas) {
  const out = [];
  for (const p of pessoas) {
    if (!p.ativo || !p.rotulo || p.tipo === "ente") continue;
    const nomes = [p.nome, ...(p.apelidos || [])].filter((n) => n && !soIniciais(n));
    nomes.forEach((nome, idx) => {
      const sig = palavras(nome).filter((w) => !PARTICULAS.has(chave(w)));
      out.push({
        id: p.id,
        rotulo: p.rotulo,
        pf: p.tipo !== "pj",
        nSig: sig.length,
        S: new Set(palavras(nome).map(chave)),
        k0: sig.length ? chave(sig[0]) : "",
        rxCompleto: regexNomeCompleto(nome),
        rxForcados: idx === 0 ? (p.forcados || []).map(regexPalavra) : [],
      });
    });
    if (!nomes.length && (p.forcados || []).length) {
      out.push({ id: p.id, rotulo: p.rotulo, pf: true, nSig: 0, S: new Set(), k0: "", rxCompleto: null, rxForcados: p.forcados.map(regexPalavra) });
    }
  }
  return out.sort((a, b) => b.nSig - a.nSig);
}

function tokenizar(texto) {
  const toks = [];
  const re = new RegExp(PAL_RE.source, "g");
  let m;
  while ((m = re.exec(texto))) {
    const s = m[0];
    toks.push({ s, i: m.index, f: m.index + s.length, k: chave(s), cap: MAIUSC_RE.test(s) });
  }
  return toks;
}

function ligados(texto, a, b) {
  const gap = texto.slice(a.f, b.i);
  if (gap.length > 0 && /^[ \t]*\n?[ \t]*$/.test(gap)) return true;
  if (gap === "-") return true;
  return a.s.length === 1 && /^\.[ \t]*\n?[ \t]*$/.test(gap);
}

// Sequências de palavras com inicial maiúscula (com "da", "de", "dos"... no meio).
function corridas(texto, toks) {
  const runs = [];
  let cur = [];
  for (let j = 0; j < toks.length; j++) {
    const t = toks[j];
    const eleg = (t.cap && t.k !== "e") || CONECTORES.has(t.k);
    if (eleg && cur.length && ligados(texto, toks[cur[cur.length - 1]], t)) cur.push(j);
    else {
      if (cur.length) runs.push(cur);
      cur = eleg ? [j] : [];
    }
  }
  if (cur.length) runs.push(cur);
  return runs
    .map((r) => {
      let a = 0;
      let b = r.length;
      while (a < b && !toks[r[a]].cap) a++;
      while (b > a && !toks[r[b - 1]].cap) b--;
      return r.slice(a, b);
    })
    .filter((r) => r.length);
}

// Trocas de partes do nome: "Maria Santos", "Maria da Silva" (com o prenome), ou a sequência inteira
// só com palavras do nome ("Silva Santos" sozinho), ou uma palavra isolada do nome ("Santos", fora de outro nome).
function trocasParciais(texto, pessoas) {
  const toks = tokenizar(texto);
  const usados = new Uint8Array(toks.length);
  const trocas = [];
  for (const run of corridas(texto, toks)) {
    const sigRun = run.filter((j) => !CONECTORES.has(toks[j].k) && toks[j].s.length > 1);
    for (const P of pessoas) {
      let w = [];
      const fechar = () => {
        let a = 0;
        let b = w.length;
        while (a < b && (CONECTORES.has(toks[w[a]].k) || (toks[w[a]].s.length === 1 && P.k0.length > 1))) a++;
        while (b > a && CONECTORES.has(toks[w[b - 1]].k)) b--;
        const jan = w.slice(a, b);
        w = [];
        if (!jan.length) return;
        const contadas = jan.filter((j) => toks[j].s.length > 1 && !CONECTORES.has(toks[j].k));
        if (!contadas.length) return;
        const temPrenome = contadas.some((j) => toks[j].k === P.k0);
        const inteira = sigRun.every((j) => jan.includes(j));
        let ok = false;
        if (contadas.length >= 2) ok = temPrenome || inteira;
        else {
          const k = toks[contadas[0]].k;
          const util = k.length >= 3 && !GENERICAS.has(k) && !PARTICULAS.has(k);
          ok = util && (inteira || (P.pf && k === P.k0));
        }
        if (!ok) return;
        for (const j of jan) usados[j] = 1;
        trocas.push([toks[jan[0]].i, toks[jan[jan.length - 1]].f, P]);
      };
      for (const j of run) {
        if (!usados[j] && (P.S.has(toks[j].k) || (w.length && CONECTORES.has(toks[j].k)))) w.push(j);
        else fechar();
      }
      fechar();
    }
  }
  return trocas;
}

function aplicarTrocas(texto, trocas, porPessoa) {
  trocas.sort((a, b) => a[0] - b[0]);
  let out = "";
  let pos = 0;
  for (const [a, b, P] of trocas) {
    if (a < pos) continue;
    out += texto.slice(pos, a) + P.rotulo;
    pos = b;
    porPessoa[P.id] = (porPessoa[P.id] || 0) + 1;
  }
  return out + texto.slice(pos);
}

export function trocarNomes(texto, pessoas, porPessoa) {
  let t = texto;
  // 1) nome completo (aceita caixa, acento, quebra de linha e "da/de/dos" omitidos)
  for (const P of pessoas) {
    if (!P.rxCompleto) continue;
    t = t.replace(P.rxCompleto, () => {
      porPessoa[P.id] = (porPessoa[P.id] || 0) + 1;
      return P.rotulo;
    });
  }
  // 2) partes do nome
  t = aplicarTrocas(t, trocasParciais(t, pessoas), porPessoa);
  // 3) palavras que o usuário mandou ocultar em qualquer lugar
  for (const P of pessoas) {
    for (const rx of P.rxForcados) {
      t = t.replace(rx, () => {
        porPessoa[P.id] = (porPessoa[P.id] || 0) + 1;
        return P.rotulo;
      });
    }
  }
  // "... em face de R. C. D. T.." -> um ponto só
  for (const r of new Set(pessoas.map((P) => P.rotulo))) {
    if (r.endsWith(".")) t = t.split(r + ".").join(r);
  }
  return t;
}

// Anonimiza uma lista de páginas (strings). Devolve as páginas trocadas e as contagens.
export function anonimizarPaginas(paginas, pessoas, cats) {
  const prep = prepararPessoas(pessoas);
  const cont = {};
  const porPessoa = {};
  const saida = paginas.map((txt) => trocarNomes(trocarPadroes(txt, cats, cont), prep, porPessoa));
  return { paginas: saida, cont, porPessoa };
}

// ---------------------------------------------------------------------------------------------
// Nome por extenso que corresponde às iniciais da capa ("P. H. S. T." -> "Pedro Henrique Souza Tavares", exemplo fictício)

function letrasDoNome(tokens, comParticulas) {
  return tokens
    .filter((t) => comParticulas || !PARTICULAS.has(t.k))
    .map((t) => semAcento(t.s.charAt(0)).toUpperCase())
    .join("");
}

export function nomesPorIniciais(textos, rotuloIniciais) {
  const alvo = palavras(rotuloIniciais).map((w) => semAcento(w).toUpperCase()).join("");
  if (alvo.length < 3) return [];
  const achados = new Map();
  for (const t of textos) {
    const toks = tokenizar(t);
    for (const run of corridas(t, toks)) {
      // janelas dentro da sequência que comecem e terminem em palavra "cheia"
      for (let a = 0; a < run.length; a++) {
        const ta = toks[run[a]];
        if (ta.s.length < 2 || PARTICULAS.has(ta.k) || PARADA.has(ta.k)) continue;
        for (let b = a + 1; b < run.length && b - a < 8; b++) {
          const tb = toks[run[b]];
          if (PARADA.has(tb.k)) break;
          if (tb.s.length < 2 || PARTICULAS.has(tb.k)) continue;
          const jan = run.slice(a, b + 1).map((j) => toks[j]);
          const cheias = jan.filter((x) => x.s.length > 1 && !PARTICULAS.has(x.k));
          if (cheias.length < 2) continue;
          if (letrasDoNome(jan, false) !== alvo && letrasDoNome(jan, true) !== alvo) continue;
          const nome = t.slice(ta.i, tb.f).replace(/\s+/g, " ");
          const k = chave(nome);
          const reg = achados.get(k) || { nome, n: 0 };
          reg.n++;
          achados.set(k, reg);
        }
      }
    }
  }
  return [...achados.values()].sort((x, y) => y.n - x.n);
}

// Palavras que não fazem parte de nome de pessoa (cortam o "nome ao redor" na conferência).
const PARADA = new Set(
  ("representando representada representado endereco quadra rua avenida lote conjunto casa bloco cpf rg cnpj peticao " +
    "documentos documento outros menor impubere brasileira brasileiro solteira solteiro casada casado divorciada " +
    "divorciado autora autor reu re apelante apelado apelada agravante agravado agravada requerente requerido requerida " +
    "genitora genitor filha adolescente crianca assinado eletronicamente contra face lei nome mae pai contratos " +
    "contrato acao guarda alimentos alimentanda alimentando sr sra dr dra dona senhor senhora nascida nascido " +
    "portadora portador inscrita inscrito exequente executado executada embargante embargado interessado interessada " +
    "terceiro terceira vara juizado juizo juiz juiza promotor promotora defensor defensora advogado advogada oab " +
    "perito perita testemunha informante declarante manifestacao audio conversa video oitiva contato ata termo laudo " +
    "relatorio estudo psicossocial social certidao decisao sentenca despacho oficio procuracao comprovante declaracao " +
    "hipossuficiencia identificacao em no na o a os as por para com sem que e ao aos da do das dos pelo pela " +
    "perfil num pag id fls brasilia df tjdft tribunal justica distrito federal ministerio publico defensoria " +
    "segredo sigiloso processo autos vistos").split(" "),
);

// Conferência final: onde ainda aparecem palavras dos nomes trocados, agrupado pelo nome em volta.
export function vestigios(textos, pessoas) {
  const alvo = new Map();
  for (const p of pessoas) {
    if (!p.ativo || p.tipo === "pj" || p.tipo === "ente") continue; // sobrenome de família é o que importa
    for (const nome of [p.nome, ...(p.apelidos || [])]) {
      for (const w of palavras(nome)) {
        const k = chave(w);
        if (k.length < 3 || PARTICULAS.has(k) || alvo.has(k)) continue;
        alvo.set(k, { pessoaId: p.id, rotulo: p.rotulo });
      }
    }
  }
  const grupos = new Map();
  if (!alvo.size) return [];
  textos.forEach((t, ti) => {
    const toks = tokenizar(t);
    const runDe = new Map();
    for (const run of corridas(t, toks)) for (const j of run) runDe.set(j, run);
    toks.forEach((tk, j) => {
      const info = alvo.get(tk.k);
      if (!info) return;
      const run = runDe.get(j) || [j];
      const pos = run.indexOf(j);
      let a = pos;
      let b = pos;
      while (a > 0 && !PARADA.has(toks[run[a - 1]].k)) a--;
      while (b < run.length - 1 && !PARADA.has(toks[run[b + 1]].k)) b++;
      while (a < pos && PARTICULAS.has(toks[run[a]].k)) a++;
      while (b > pos && PARTICULAS.has(toks[run[b]].k)) b--;
      const ini = toks[run[a]].i;
      const fim = toks[run[b]].f;
      const nome = t.slice(ini, fim).replace(/\s+/g, " ");
      const cheias = run.slice(a, b + 1).filter((x) => toks[x].s.length > 1 && !PARTICULAS.has(toks[x].k));
      const k = chave(nome);
      let g = grupos.get(k);
      if (!g) {
        const ca = Math.max(0, ini - 70);
        const cb = Math.min(t.length, fim + 70);
        g = {
          chave: k,
          nome,
          palavra: tk.s,
          palavraChave: tk.k,
          pessoaId: info.pessoaId,
          rotulo: info.rotulo,
          unica: cheias.length <= 1,
          comum: GENERICAS.has(tk.k),
          n: 0,
          trecho: {
            antes: (ca > 0 ? "…" : "") + t.slice(ca, ini).replace(/\s+/g, " "),
            nome,
            depois: t.slice(fim, cb).replace(/\s+/g, " ") + (cb < t.length ? "…" : ""),
          },
          doc: ti,
        };
        grupos.set(k, g);
      }
      g.n++;
    });
  });
  return [...grupos.values()].sort((x, y) => Number(x.comum) - Number(y.comum) || y.n - x.n);
}

// ---------------------------------------------------------------------------------------------
// Pessoas dos autos: junta as capas (agravo + origem), tira repetidos e acha o nome por extenso
// de quem a capa já traz só em iniciais (menor, em regra).

export function pessoasDosAutos(docs) {
  const mapa = new Map();
  const lista = [];
  for (const d of docs) {
    for (const { nome, papel } of d.capa.partes) {
      const k = chave(nome);
      let p = mapa.get(k);
      if (!p) {
        const tipo = tipoDaParte(nome, papel);
        p = {
          id: "p" + lista.length,
          nome,
          papeis: [],
          tipo,
          origem: "capa",
          ativo: tipo === "pf" || tipo === "pj",
          // quem a capa já traz em iniciais fica com as iniciais da capa, como estão
          rotulo: tipo === "ente" ? nome : soIniciais(nome) ? nome.replace(/\s+/g, " ").trim() : iniciais(nome),
          apelidos: [],
          achados: [],
          forcados: [],
        };
        mapa.set(k, p);
        lista.push(p);
      }
      if (!p.papeis.includes(papel)) p.papeis.push(papel);
    }
  }
  const textos = docs.flatMap((d) => d.paginas.map((pg) => pg.texto));
  // partes de outras capas juntadas aos autos (inventário, processo conexo...): "NOME (HERDEIRO)"
  for (const { nome, papel } of partesEmOutrasCapas(textos)) {
    const k = chave(nome);
    if (mapa.has(k) || lista.some((p) => chave(p.nome).includes(k) || k.includes(chave(p.nome)))) continue;
    const tipo = tipoDaParte(nome, papel);
    const p = {
      id: "p" + lista.length,
      nome,
      papeis: [papel + " (em outra capa nos autos)"],
      tipo,
      origem: "autos",
      ativo: tipo === "pf" || tipo === "pj",
      rotulo: tipo === "ente" ? nome : iniciais(nome),
      apelidos: [],
      achados: [],
      forcados: [],
    };
    mapa.set(k, p);
    lista.push(p);
  }
  for (const p of lista) {
    if (p.tipo === "pf" && soIniciais(p.nome)) {
      p.achados = nomesPorIniciais(textos, p.nome).map((a) => ({ ...a, ativo: true }));
      p.apelidos = p.achados.map((a) => a.nome);
    }
  }
  return lista;
}

// "VIVIANE DE TAL (HERDEIRO)" no meio do texto: capa de outro processo juntada aos autos.
const PAPEIS_OUTRAS = [
  "HERDEIR[OA]S?", "INVENTARIANTE", "INVENTARIAD[OA]", "AUTORA?", "R[ÉE]U", "R[ÉE]", "REQUERENTE", "REQUERID[OA]",
  "EXEQUENTE", "EXECUTAD[OA]", "APELANTE", "APELAD[OA]", "AGRAVANTE", "AGRAVAD[OA]", "EMBARGANTE", "EMBARGAD[OA]",
  "INTERESSAD[OA]", "TERCEIR[OA] INTERESSAD[OA]", "REPRESENTANTE LEGAL", "MENOR", "ALIMENTAND[OA]", "ALIMENTANTE",
  "CURATELAD[OA]", "INTERDITAND[OA]", "INTERDITAD[OA]", "TUTELAD[OA]", "IMPETRANTE", "LITISCONSORTE", "CREDOR[A]?",
  "DEVEDOR[A]?", "CONFINANTE", "VÍTIMA", "VITIMA", "OFENDID[OA]",
].join("|");
const OUTRA_CAPA_RE = new RegExp(String.raw`(?:^|[\n),;:])[ \t]*([A-ZÀ-ÖØ-Þ][A-ZÀ-ÖØ-Þ'’.\- ]{4,90}?)[ \t]*\((${PAPEIS_OUTRAS})\)`, "g");
const CABECALHOS = /^(PARTES|ADVOGADOS|POLO ATIVO|POLO PASSIVO|OUTROS PARTICIPANTES|DOCUMENTOS)\s+/;

export function partesEmOutrasCapas(textos) {
  const vistos = new Map();
  for (const t of textos) {
    for (const m of t.matchAll(OUTRA_CAPA_RE)) {
      let nome = m[1].replace(/\s+/g, " ").trim();
      while (CABECALHOS.test(nome)) nome = nome.replace(CABECALHOS, "");
      const sig = palavras(nome).filter((w) => !PARTICULAS.has(chave(w)));
      if (sig.length < 2 || sig.every((w) => w.length === 1) || /\d/.test(nome)) continue;
      const k = chave(nome);
      if (!vistos.has(k)) vistos.set(k, { nome, papel: m[2] });
    }
  }
  return [...vistos.values()];
}

export function novaPessoa(nome, id) {
  return {
    id,
    nome: nome.replace(/\s+/g, " ").trim(),
    papeis: [],
    tipo: "pf",
    origem: "manual",
    ativo: true,
    rotulo: iniciais(nome),
    apelidos: [],
    achados: [],
    forcados: [],
  };
}
