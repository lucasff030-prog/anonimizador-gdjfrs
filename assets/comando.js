// Monta UM PDF só: comando interno + Parte I (versão anonimizada do texto) + Parte II (cópia integral).
// As páginas das íntegras originais não são alteradas: entram no fim, na ordem, e as novas páginas vão na frente.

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
export const REGRA_EMENTA =
  "Além das iniciais, a ementa não cita nenhum outro elemento que permita identificar as partes: nomes de filhos, parentes, testemunhas ou outras pessoas; endereços, bairros, regiões administrativas, escolas e locais de trabalho; datas de nascimento e idades; números de documentos, telefones, placas e matrículas de imóveis; números de outros processos ligados às partes.";
export const REGRA_PARTES =
  "Este PDF tem, depois do comando, duas partes. Parte I: versão anonimizada do texto da íntegra, com as partes já pelas iniciais e os dados pessoais omitidos; use-a para ler e transcrever trechos. Parte II: cópia integral da íntegra baixada do PJe, sem alterações, com fotos e documentos digitalizados. Os Ids (rodapé \"Num. ... - Pág. ...\") são os mesmos nas duas partes.";
const FECHO = (data) => `Esta página não integra os autos e não deve ser citada. Inserida em ${data} pela plataforma do Gabinete do Des. Firmo.`;

// dados: { processo, sigilo, linhas: [{papel, nome, extenso: [], minuta}], data }
export function textoComando(d) {
  const L = ["COMANDO INTERNO DO GABINETE (NÃO INTEGRA OS AUTOS)", "PROCESSO EM SEGREDO DE JUSTIÇA", d.processo, ""];
  L.push("1. Na minuta, as partes aparecem SOMENTE pelas iniciais.", REGRA_INICIAIS, "");
  for (const l of d.linhas) {
    L.push(`- ${l.papel}: ${l.nome}${l.extenso.length ? ` (nos autos também: ${l.extenso.join("; ")})` : ""}. Na minuta: ${l.minuta}`);
  }
  L.push("", "2. Na ementa, nenhum outro elemento que permita identificar as partes.", REGRA_EMENTA, "", FECHO(d.data));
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

// Escreve páginas novas na frente do documento, em sequência.
function escritor(doc, f, rgb) {
  let W = 595.28;
  let H = 841.89;
  const idxPrimeira = 0;
  if (doc.getPageCount()) {
    const s = doc.getPage(idxPrimeira).getSize();
    const rot = doc.getPage(idxPrimeira).getRotation().angle % 180 !== 0;
    const [w, h] = rot ? [s.height, s.width] : [s.width, s.height];
    if (w > 400 && h > 500 && h > w) [W, H] = [w, h];
  }
  const cor = (c) => rgb(c[0] / 255, c[1] / 255, c[2] / 255);
  const M = 56;
  const e = { doc, f, W, H, M, LARG: W - 2 * M, cor, idx: 0, pg: null, y: 0, secao: "" };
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
  e.paragrafo = (texto, { fonte = f.times, tam = 11.5, c = TINTA, esp = 1.38, x = M, larg = e.LARG } = {}) => {
    for (const l of quebrar(texto, fonte, tam, larg)) {
      e.cabe(tam * esp);
      if (l) e.pg.drawText(l, { x, y: e.y - tam, size: tam, font: fonte, color: cor(c) });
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

function desenharComando(e, d) {
  const { f, M, LARG, cor } = e;
  e.faixa("COMANDO INTERNO DO GABINETE · NÃO INTEGRA OS AUTOS", "Processo em segredo de justiça");
  e.secao = "COMANDO INTERNO DO GABINETE (continuação)";
  e.paragrafo(d.processo, { fonte: f.helvB, tam: 11, c: NAVY });
  if (d.sigilo) e.paragrafo(`Capa do PJe: Nível de Sigilo ${d.sigilo}`, { fonte: f.helv, tam: 9.5, c: CINZA });
  e.y -= 10;
  e.paragrafo(REGRA_PARTES, { fonte: f.helv, tam: 9.5, c: CINZA, esp: 1.45 });
  e.y -= 12;
  e.paragrafo("1. Na minuta, as partes aparecem SOMENTE pelas iniciais.", { fonte: f.timesB, tam: 14, c: NAVY });
  e.y -= 4;
  e.paragrafo(REGRA_INICIAIS);
  e.y -= 10;
  // uma parte por bloco (lista linear: o texto lido em sequência não se embaralha)
  for (const l of d.linhas) {
    const nome = l.nome + (l.extenso.length ? ` (nos autos também: ${l.extenso.join("; ")})` : "");
    const lPapel = quebrar(l.papel, f.helvB, 8, LARG - 16);
    const lNome = quebrar("Nome nos autos: " + nome, f.times, 11, LARG - 16);
    const alt = lPapel.length * 10.5 + lNome.length * 14.5 + 17 + 16;
    e.cabe(alt);
    e.pg.drawRectangle({ x: M, y: e.y - alt, width: LARG, height: alt, color: cor(FUNDO) });
    e.pg.drawRectangle({ x: M, y: e.y - alt, width: 3, height: alt, color: cor(OURO) });
    let yy = e.y - 8;
    for (const t of lPapel) {
      e.pg.drawText(t, { x: M + 14, y: yy - 8, size: 8, font: f.helvB, color: cor(CINZA) });
      yy -= 10.5;
    }
    yy -= 2;
    for (const t of lNome) {
      e.pg.drawText(t, { x: M + 14, y: yy - 11, size: 11, font: f.times, color: cor(TINTA) });
      yy -= 14.5;
    }
    e.pg.drawText("Na minuta: ", { x: M + 14, y: yy - 12, size: 11, font: f.times, color: cor(TINTA) });
    e.pg.drawText(winAnsi(l.minuta), { x: M + 14 + f.times.widthOfTextAtSize("Na minuta: ", 11), y: yy - 12, size: 12.5, font: f.timesB, color: cor(NAVY) });
    e.y -= alt + 6;
  }
  e.y -= 16;
  e.cabe(80);
  e.paragrafo("2. Na ementa, nenhum outro elemento que permita identificar as partes.", { fonte: f.timesB, tam: 14, c: NAVY });
  e.y -= 4;
  e.paragrafo(REGRA_EMENTA);
  e.y -= 18;
  e.cabe(40);
  e.pg.drawLine({ start: { x: M, y: e.y }, end: { x: M + LARG, y: e.y }, thickness: 0.8, color: cor(OURO) });
  e.y -= 8;
  e.paragrafo(FECHO(d.data), { fonte: f.helv, tam: 8.5, c: CINZA, esp: 1.45 });
}

// anon: { resumo, secoes: [{titulo, paginas: [{n, total, texto, vazia}]}] }
function desenharAnonimizada(e, anon) {
  const { f } = e;
  e.faixa("PARTE I · NÃO INTEGRA OS AUTOS", "Versão anonimizada do texto");
  e.secao = "PARTE I · VERSÃO ANONIMIZADA DO TEXTO";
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

// partes: [{titulo, total}] na ordem em que estão no fim do PDF
function desenharSeparador(e, inicio, partes) {
  e.faixa("PARTE II", "Cópia integral");
  e.secao = "";
  e.paragrafo(
    "As páginas seguintes são a íntegra baixada do PJe, completa e sem alterações, com fotos e documentos digitalizados.",
    { tam: 12 },
  );
  e.y -= 8;
  let p = inicio;
  for (const s of partes) {
    e.paragrafo(`${s.titulo}: páginas ${p} a ${p + s.total - 1} deste PDF (${s.total} páginas).`, { tam: 12, fonte: e.f.timesB, c: NAVY });
    p += s.total;
  }
}

async function fontes(doc, StandardFonts) {
  return {
    helv: await doc.embedFont(StandardFonts.Helvetica),
    helvB: await doc.embedFont(StandardFonts.HelveticaBold),
    times: await doc.embedFont(StandardFonts.TimesRoman),
    timesB: await doc.embedFont(StandardFonts.TimesRomanBold),
  };
}

// Só o comando (para usar à parte).
export async function pdfSoComando(PDFLib, d) {
  const doc = await PDFLib.PDFDocument.create();
  desenharComando(escritor(doc, await fontes(doc, PDFLib.StandardFonts), PDFLib.rgb), d);
  return doc.save();
}

// UM PDF: comando + Parte I + Parte II.
// arquivos: [{bytes}] na ordem (agravo antes da origem; partes da íntegra na ordem);
// integrais: [{titulo, total}] para o separador da Parte II.
export async function montarSaida(PDFLib, arquivos, d, anon, integrais) {
  const { PDFDocument, StandardFonts, rgb } = PDFLib;
  const abrirPdf = (b) => PDFDocument.load(b, { ignoreEncryption: true, updateMetadata: false });
  const doc = await abrirPdf(arquivos[0].bytes);
  for (const a of arquivos.slice(1)) {
    const outro = await abrirPdf(a.bytes);
    const copias = await doc.copyPages(outro, outro.getPageIndices());
    for (const pg of copias) doc.addPage(pg);
  }
  const e = escritor(doc, await fontes(doc, StandardFonts), rgb);
  desenharComando(e, d);
  desenharAnonimizada(e, anon);
  // o separador ocupa 1 página: a cópia integral começa logo depois dele
  desenharSeparador(e, e.idx + 2, integrais);
  return doc.save();
}
