// Extrai o texto de um PDF com o pdf.js, página a página, montando as linhas pela posição na página.
// Recebe a biblioteca pdf.js já carregada (navegador ou Node) e os bytes do arquivo.

const RODAPE_RE = /^(Num\.\s*\d{6,12}\s*-\s*P[áa]g\.|Assinado eletronicamente por|https?:\/\/pje|listView\.seam|N[úu]mero do documento:|N[úu]mero do processo:|Este documento foi gerado pelo usu[áa]rio|Perfil:)/i;

function montarLinhas(itens) {
  const its = itens.filter((i) => i.s.length);
  if (!its.length) return "";
  const giradas = its.filter((i) => i.rot).length;
  if (giradas > its.length / 2) {
    // página girada: fica a ordem do próprio arquivo
    return its.map((i) => i.s + (i.eol ? "\n" : "")).join("").replace(/[ \t]+/g, " ");
  }
  const arr = its.slice().sort((a, b) => b.y - a.y || a.x - b.x);
  const linhas = [];
  for (const it of arr) {
    const ult = linhas[linhas.length - 1];
    const tol = Math.max(2, Math.min(it.h || 10, ult ? ult.h || 10 : 10) * 0.45);
    if (ult && Math.abs(ult.y - it.y) <= tol) {
      ult.itens.push(it);
      if (it.h > ult.h) ult.h = it.h;
    } else linhas.push({ y: it.y, h: it.h, itens: [it] });
  }
  return linhas
    .map((l) => {
      l.itens.sort((a, b) => a.x - b.x);
      let s = "";
      let fimAnt = null;
      for (const it of l.itens) {
        if (s && fimAnt !== null) {
          const gap = it.x - fimAnt;
          if (gap > (it.h || 10) * 0.15 && !/\s$/.test(s) && !/^\s/.test(it.s)) s += " ";
        }
        s += it.s;
        fimAnt = it.x + (it.w || 0);
      }
      return s.replace(/[ \t]+/g, " ").trimEnd();
    })
    .join("\n");
}

function corpoVazio(texto) {
  const corpo = texto
    .split("\n")
    .filter((l) => l.trim() && !RODAPE_RE.test(l.trim()))
    .join("");
  return corpo.replace(/\s/g, "").length < 25;
}

export async function extrairPdf(pdfjs, dados, { aoProgresso, base = "" } = {}) {
  const tarefa = pdfjs.getDocument({
    data: dados,
    isEvalSupported: false,
    disableFontFace: true,
    useSystemFonts: false,
    cMapUrl: base + "vendor/pdfjs/cmaps/",
    cMapPacked: true,
    standardFontDataUrl: base + "vendor/pdfjs/standard_fonts/",
    verbosity: 0,
  });
  const doc = await tarefa.promise;
  const total = doc.numPages;
  const paginas = [];
  for (let n = 1; n <= total; n++) {
    const pg = await doc.getPage(n);
    const tc = await pg.getTextContent();
    const itens = tc.items
      .filter((i) => typeof i.str === "string")
      .map((i) => ({
        s: i.str,
        x: i.transform[4],
        y: i.transform[5],
        w: i.width,
        h: Math.hypot(i.transform[2], i.transform[3]) || i.height || 0,
        eol: !!i.hasEOL,
        rot: Math.abs(i.transform[1]) > 0.01 || Math.abs(i.transform[2]) > 0.01,
      }));
    const texto = montarLinhas(itens);
    paginas.push({ n, texto, vazia: corpoVazio(texto), itens: n <= 3 ? itens : undefined });
    pg.cleanup();
    if (aoProgresso) aoProgresso(n, total);
  }
  await tarefa.destroy();
  return paginas;
}
