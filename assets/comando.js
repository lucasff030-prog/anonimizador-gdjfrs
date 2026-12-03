// Monta UM PDF só: comando interno (1 página) + Parte I (texto anonimizado) + Parte II (íntegra completa, sem alteração).

const NAVY = [27, 42, 74];
const OURO = [168, 132, 63];
const CINZA = [90, 96, 110];
const TINTA = [30, 35, 48];
const FUNDO = [247, 242, 231];

// Fontes padrão do PDF só aceitam o alfabeto latino (WinAnsi): o resto é adaptado ou sai.
const WINANSI_EXTRA = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ");
function winAnsi(s) {
  return String(s ?? "")
    .normalize("NFC")
    .replace(/[   \t]/g, " ")
    .replace(/[‐‑−]/g, "-")
    .replace(/[^ -~¡-ÿ\n]/g, (c) => {
      if (WINANSI_EXTRA.has(c)) return c;
      const base = c.normalize("NFD").replace(/[̀-ͯ]/g, "");
      return /^[ -~¡-ÿ]+$/.test(base) ? base : "";
    });
}

export const REGRA_INICIAIS =
  "Em toda a minuta (cabeçalho, relatório, fundamentação, dispositivo e ementa), inclusive dentro de transcrições de decisões, petições, laudos e demais documentos, nenhuma parte é chamada pelo nome por extenso: use apenas as iniciais indicadas abaixo. Entes públicos ficam por extenso.";
export const REGRA_VOTO =
  "O relatório e o voto examinam a íntegra completa (Parte II), inclusive fotos e documentos, e não apenas o texto anonimizado: tratam dos fatos e dos dados específicos necessários ao julgamento do caso, sempre com as partes pelas iniciais.";
export const REGRA_EMENTA =
  "A ementa toma por base o texto anonimizado (Parte I) e, além das iniciais, não cita nenhum outro elemento que permita identificar as partes: nomes de filhos, parentes, testemunhas ou outras pessoas; endereços, bairros, regiões administrativas, escolas e locais de trabalho; datas de nascimento e idades; números de documentos, telefones, placas e matrículas de imóveis; números de outros processos ligados às partes.";
export const TITULO_VOTO = "2. Relatório e voto: com base na íntegra completa.";
export const TITULO_EMENTA = "3. Na ementa, nenhum elemento que permita identificar as partes.";
export const fecho = (data) =>
  `Esta página não integra os autos e não deve ser citada. Inserida em ${data} pela plataforma do Gabinete do Des. Firmo.`;

// "Neste PDF: Parte I, texto anonimizado (páginas 2 a 170); Parte II, íntegra completa: íntegra da apelação (páginas 172 a 549)."
// plano: { parteI: [de, ate] | null, integrais: [{titulo, total, de}] }
export function linhaOrdem(plano) {
  const ints = plano.integrais
    .map((s) => `${s.titulo.charAt(0).toLowerCase()}${s.titulo.slice(1)}${s.de ? ` (páginas ${s.de} a ${s.de + s.total - 1})` : ""}`)
    .join("; ");
  const I = plano.parteI ? ` (páginas ${plano.parteI[0]} a ${plano.parteI[1]})` : "";
  return `Neste PDF, depois desta página: Parte I, o texto da íntegra já anonimizado${I}, base da ementa; Parte II, a íntegra completa, sem alterações, com fotos e documentos (${ints}), base do relatório e do voto.`;
}

// dados: { processo, sigilo, linhas: [{papel, nome, extenso: [], minuta}], data }
export function textoComando(d, plano) {
  const L = ["COMANDO INTERNO DO GABINETE (NÃO INTEGRA OS AUTOS)", "PROCESSO EM SEGREDO DE JUSTIÇA", d.processo];
  if (plano) L.push(linhaOrdem(plano));
  L.push("", "1. Na minuta, as partes aparecem SOMENTE pelas iniciais.", REGRA_INICIAIS, "");
  for (const l of d.linhas) {
    L.push(`- ${l.papel}: ${l.nome}${l.extenso.length ? ` (nos autos também: ${l.extenso.join("; ")})` : ""}. Na minuta: ${l.minuta}`);
  }
  L.push("", TITULO_VOTO, REGRA_VOTO, "", TITULO_EMENTA, REGRA_EMENTA, "", fecho(d.data));
  return L.join("\n");
}

function quebrar(texto, fonte, tam, largura) {
  const linhas = [];
  for (const par of winAnsi(texto).split("\n")) {
    let atual = "";
    for (const palavra of par.split(/ +/).filter(Boolean)) {
      const tentativa = atual ? atual + " " + palavra : palavra;
      if (fonte.widthOfTextAtSize(tentativa, tam) <= largura) atual = tentativa;
      else {
        if (atual) linhas.push(atual);
        let p = palavra;
        while (fonte.widthOfTextAtSize(p, tam) > largura && p.length > 1) {
          let n = p.length - 1;
          while (n > 1 && fonte.widthOfTextAtSize(p.slice(0, n), tam) > largura) n--;
          linhas.push(p.slice(0, n));
          p = p.slice(n);
        }
        atual = p;
      }
    }
    linhas.push(atual);
  }
  return linhas;
}

function tamanhoPagina(doc) {
  let W = 595.28;
  let H = 841.89;
  if (doc.getPageCount()) {
    const pg = doc.getPage(0);
    const s = pg.getSize();
    const rot = pg.getRotation().angle % 180 !== 0;
    const [w, h] = rot ? [s.height, s.width] : [s.width, s.height];
    if (w > 400 && h > 500 && h > w) [W, H] = [w, h];
  }
  return [W, H];
}

// Desenha o comando na frente do documento. Com `ensaio`, só mede: devolve quantas páginas ocuparia.
function desenharComando(doc, f, rgb, d, ordem, k, ensaio) {
  const [W, H] = tamanhoPagina(doc);
  const cor = (c) => rgb(c[0] / 255, c[1] / 255, c[2] / 255);
  const M = 56 * Math.max(k, 0.8);
  const LARG = W - 2 * M;
  const nada = { drawText() {}, drawRectangle() {}, drawLine() {} };
  let paginas = 0;
  let pg;
  let y;
  const nova = () => {
    pg = ensaio ? nada : doc.insertPage(paginas, [W, H]);
    paginas++;
    y = H - M;
    if (paginas > 1) {
      pg.drawText(winAnsi("COMANDO INTERNO DO GABINETE (continuação)"), { x: M, y: y - 9, size: 8.5, font: f.helvB, color: cor(OURO) });
      y -= 26;
    }
  };
  const cabe = (alt) => {
    if (y - alt < M * 0.7) nova();
  };
  const paragrafo = (texto, { fonte = f.times, tam = 11.5, c = TINTA, esp = 1.36 } = {}) => {
    const t = tam * k;
    for (const l of quebrar(texto, fonte, t, LARG)) {
      cabe(t * esp);
      if (l) pg.drawText(l, { x: M, y: y - t, size: t, font: fonte, color: cor(c) });
      y -= t * esp;
    }
  };

  // faixa do topo
  nova();
  const faixa = 84 * k;
  pg.drawRectangle({ x: 0, y: H - faixa, width: W, height: faixa, color: cor(NAVY) });
  pg.drawRectangle({ x: 0, y: H - faixa - 3, width: W, height: 3, color: cor(OURO) });
  pg.drawText(winAnsi("COMANDO INTERNO DO GABINETE · NÃO INTEGRA OS AUTOS"), { x: M, y: H - 31 * k, size: 8.5 * k, font: f.helvB, color: rgb(0.85, 0.75, 0.53) });
  pg.drawText(winAnsi("Processo em segredo de justiça"), { x: M, y: H - 61 * k, size: 21 * k, font: f.timesB, color: rgb(1, 1, 1) });
  y = H - faixa - 24 * k;
  paragrafo(d.processo, { fonte: f.helvB, tam: 11, c: NAVY });
  if (d.sigilo) paragrafo(`Capa do PJe: Nível de Sigilo ${d.sigilo}`, { fonte: f.helv, tam: 9, c: CINZA });
  if (ordem) paragrafo(ordem, { fonte: f.helv, tam: 9, c: CINZA });
  y -= 12 * k;

  paragrafo("1. Na minuta, as partes aparecem SOMENTE pelas iniciais.", { fonte: f.timesB, tam: 14, c: NAVY });
  y -= 3 * k;
  paragrafo(REGRA_INICIAIS);
  y -= 8 * k;

  // uma parte por bloco (lista linear: o texto lido em sequência não se embaralha)
  for (const l of d.linhas) {
    const nome = l.nome + (l.extenso.length ? ` (nos autos também: ${l.extenso.join("; ")})` : "");
    const tp = 8 * k;
    const tn = 11 * k;
    const tm = 12.5 * k;
    const lPapel = quebrar(l.papel, f.helvB, tp, LARG - 16);
    const lNome = quebrar("Nome nos autos: " + nome, f.times, tn, LARG - 16);
    const pad = 7 * k;
    const alt = pad + lPapel.length * tp * 1.3 + 2 * k + lNome.length * tn * 1.32 + tm * 1.25 + pad;
    cabe(alt);
    pg.drawRectangle({ x: M, y: y - alt, width: LARG, height: alt, color: cor(FUNDO) });
    pg.drawRectangle({ x: M, y: y - alt, width: 3, height: alt, color: cor(OURO) });
    let yy = y - pad;
    for (const t of lPapel) {
      pg.drawText(t, { x: M + 14, y: yy - tp, size: tp, font: f.helvB, color: cor(CINZA) });
      yy -= tp * 1.3;
    }
    yy -= 2 * k;
    for (const t of lNome) {
      pg.drawText(t, { x: M + 14, y: yy - tn, size: tn, font: f.times, color: cor(TINTA) });
      yy -= tn * 1.32;
    }
    pg.drawText("Na minuta: ", { x: M + 14, y: yy - tm, size: tn, font: f.times, color: cor(TINTA) });
    pg.drawText(winAnsi(l.minuta), { x: M + 14 + f.times.widthOfTextAtSize("Na minuta: ", tn), y: yy - tm, size: tm, font: f.timesB, color: cor(NAVY) });
    y -= alt + 5 * k;
  }
  y -= 12 * k;

  paragrafo(TITULO_VOTO, { fonte: f.timesB, tam: 14, c: NAVY });
  y -= 3 * k;
  paragrafo(REGRA_VOTO);
  y -= 12 * k;
  paragrafo(TITULO_EMENTA, { fonte: f.timesB, tam: 14, c: NAVY });
  y -= 3 * k;
  paragrafo(REGRA_EMENTA);
  y -= 14 * k;
  cabe(30 * k);
  pg.drawLine({ start: { x: M, y }, end: { x: M + LARG, y }, thickness: 0.8, color: cor(OURO) });
  y -= 7 * k;
  paragrafo(fecho(d.data), { fonte: f.helv, tam: 8.5, c: CINZA, esp: 1.45 });
  return paginas;
}

async function fontes(doc, StandardFonts) {
  return {
    helv: await doc.embedFont(StandardFonts.Helvetica),
    helvB: await doc.embedFont(StandardFonts.HelveticaBold),
    times: await doc.embedFont(StandardFonts.TimesRoman),
    timesB: await doc.embedFont(StandardFonts.TimesRomanBold),
  };
}

// Escolhe o maior tamanho de letra que deixa o comando numa página só.
function escala(doc, f, rgb, d, ordem) {
  for (const k of [1, 0.94, 0.88, 0.82, 0.76, 0.7, 0.64, 0.58]) {
    if (desenharComando(doc, f, rgb, d, ordem, k, true) === 1) return k;
  }
  return 0.58;
}

// Escreve páginas novas a partir do índice `inicio`, em sequência (Parte I e separador).
function escritor(doc, f, rgb, inicio) {
  const [W, H] = tamanhoPagina(doc);
  const cor = (c) => rgb(c[0] / 255, c[1] / 255, c[2] / 255);
  const M = 56;
  const e = { f, W, H, M, LARG: W - 2 * M, cor, idx: inicio, pg: null, y: 0, secao: "" };
  e.nova = () => {
    e.pg = doc.insertPage(e.idx++, [W, H]);
    e.y = H - M;
    if (e.secao) {
      e.pg.drawText(winAnsi(e.secao), { x: M, y: H - 34, size: 7.5, font: f.helvB, color: cor(OURO) });
      e.pg.drawLine({ start: { x: M, y: H - 40 }, end: { x: W - M, y: H - 40 }, thickness: 0.5, color: rgb(0.86, 0.82, 0.74) });
      e.y = H - 52;
    }
  };
  e.cabe = (alt) => {
    if (e.y - alt < M) e.nova();
  };
  e.paragrafo = (texto, { fonte = f.times, tam = 11.5, c = TINTA, esp = 1.38 } = {}) => {
    for (const l of quebrar(texto, fonte, tam, e.LARG)) {
      e.cabe(tam * esp);
      if (l) e.pg.drawText(l, { x: M, y: e.y - tam, size: tam, font: fonte, color: cor(c) });
      e.y -= tam * esp;
    }
  };
  e.faixa = (rotulo, titulo) => {
    e.secao = "";
    e.nova();
    const alt = 92;
    e.pg.drawRectangle({ x: 0, y: H - alt, width: W, height: alt, color: cor(NAVY) });
    e.pg.drawRectangle({ x: 0, y: H - alt - 3, width: W, height: 3, color: cor(OURO) });
    e.pg.drawText(winAnsi(rotulo), { x: M, y: H - 34, size: 8.5, font: f.helvB, color: rgb(0.85, 0.75, 0.53) });
    e.pg.drawText(winAnsi(titulo), { x: M, y: H - 66, size: 22, font: f.timesB, color: rgb(1, 1, 1) });
    e.y = H - alt - 28;
  };
  return e;
}

// anon: { resumo, secoes: [{titulo, paginas: [{n, total, texto, vazia}]}] }
function desenharParteI(e, anon) {
  const { f } = e;
  e.faixa("PARTE I · NÃO INTEGRA OS AUTOS", "Texto anonimizado");
  e.secao = "PARTE I · TEXTO ANONIMIZADO";
  e.paragrafo(anon.resumo, { fonte: f.helv, tam: 9.5, c: CINZA, esp: 1.45 });
  for (const s of anon.secoes) {
    e.y -= 14;
    e.cabe(60);
    e.paragrafo(s.titulo.toUpperCase(), { fonte: f.timesB, tam: 14, c: NAVY });
    e.y -= 2;
    for (const p of s.paginas) {
      e.cabe(40);
      e.y -= 6;
      e.paragrafo(`PÁGINA ${p.n} DE ${p.total} · ${s.titulo.toUpperCase()}`, { fonte: f.helvB, tam: 7.5, c: OURO, esp: 1.6 });
      if (p.vazia) {
        e.paragrafo(`[Página sem texto (imagem ou documento digitalizado): ver a página ${p.n} da ${s.titulo.toLowerCase()}, na Parte II.]`, { fonte: f.helv, tam: 8.5, c: CINZA });
      }
      e.paragrafo(p.texto, { tam: 9.5, esp: 1.3 });
    }
  }
}

function desenharSeparador(e, integrais) {
  e.faixa("PARTE II", "Íntegra completa");
  e.secao = "";
  e.paragrafo("As páginas seguintes são a íntegra baixada do PJe, completa e sem alterações, com fotos e documentos digitalizados.", { tam: 12 });
  e.y -= 8;
  for (const s of integrais) e.paragrafo(`${s.titulo}: páginas ${s.de} a ${s.de + s.total - 1} deste PDF (${s.total} páginas).`, { tam: 12, fonte: e.f.timesB, c: NAVY });
}

// UM PDF: comando (1 página) + Parte I (texto anonimizado) + Parte II (íntegras completas).
// arquivos: [{bytes}] na ordem (agravo antes da origem; partes da íntegra na ordem);
// integrais: [{titulo, total}] na mesma ordem.
export async function montarSaida(PDFLib, arquivos, d, anon, integrais) {
  const { PDFDocument, StandardFonts, rgb } = PDFLib;
  const abrirPdf = (b) => PDFDocument.load(b, { ignoreEncryption: true, updateMetadata: false });
  const doc = await abrirPdf(arquivos[0].bytes);
  for (const a of arquivos.slice(1)) {
    const outro = await abrirPdf(a.bytes);
    const copias = await doc.copyPages(outro, outro.getPageIndices());
    for (const pg of copias) doc.addPage(pg);
  }
  const f = await fontes(doc, StandardFonts);

  // Parte I e separador primeiro (na frente das íntegras); o comando entra depois, na frente de tudo.
  const e = escritor(doc, f, rgb, 0);
  desenharParteI(e, anon);
  const nI = e.idx;
  // a página do separador ainda vai entrar: as íntegras começam depois dela (+1 do comando)
  const plano = (nCmd) => {
    let p = nCmd + nI + 2;
    const ints = integrais.map((s) => {
      const r = { ...s, de: p };
      p += s.total;
      return r;
    });
    return { parteI: [nCmd + 1, nCmd + nI], integrais: ints };
  };
  desenharSeparador(e, plano(1).integrais);
  let ordem = linhaOrdem(plano(1));
  const k = escala(doc, f, rgb, d, ordem);
  const nCmd = desenharComando(doc, f, rgb, d, ordem, k, true);
  if (nCmd > 1) ordem = linhaOrdem(plano(nCmd)); // muitas partes: o comando passou de uma página
  desenharComando(doc, f, rgb, d, ordem, k, false);
  return doc.save();
}
