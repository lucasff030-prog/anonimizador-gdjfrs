"""Gera um PDF FICTÍCIO no formato da íntegra do PJe, para testar o site. Nomes e números inventados."""
import sys
import fitz  # PyMuPDF

saida = sys.argv[1] if len(sys.argv) > 1 else "testes/exemplo_ficticio.pdf"
doc = fitz.open()

def rodape(pg, num, n):
    pg.insert_text((70, 800), "Assinado eletronicamente por: JULIANA PRADO MONTENEGRO - 10/01/2026 10:00:00", fontsize=7)
    pg.insert_text((70, 809), "https://pje.tjdft.jus.br:443/pje/Processo/ConsultaDocumento/listView.seam?x=26011010000000000000012345678", fontsize=7)
    pg.insert_text((70, 818), "Número do documento: 26011010000000000000012345678", fontsize=7)
    pg.insert_text((70, 827), "Este documento foi gerado pelo usuário 000.***.***-00 em 03/12/2026 15:00:00", fontsize=7)
    pg.insert_text((450, 836), f"Num. {num} - Pág. {n}", fontsize=8)

# capa
pg = doc.new_page()
y = 60
for linha, tam in [("03/12/2026", 10), ("Número: 0700000-00.2026.8.07.0004", 14), ("Classe: APELAÇÃO CÍVEL", 11),
                   ("Órgão julgador colegiado: 8ª Turma Cível", 11), ("Órgão julgador: Gabinete do Des. Fictício", 11),
                   ("Última distribuição : 01/12/2026", 11), ("Valor da causa: R$ 10.000,00", 11),
                   ("Processo referência: 0700000-00.2026.8.07.0004", 11), ("Assuntos: Guarda", 11),
                   ("Nível de Sigilo: 1 (Segredo de Justiça)", 11), ("Justiça gratuita? SIM", 11)]:
    pg.insert_text((39, y), linha, fontsize=tam)
    y += 18
pg.insert_text((153, y + 10), "Partes", fontsize=9)
pg.insert_text((404, y + 10), "Advogados", fontsize=9)
y += 28
for x, txt in [(38, "MARIANA DE SOUZA TAVARES (APELANTE)"), (300, "JULIANA PRADO MONTENEGRO (ADVOGADO)"),
               (38, "ROBERTO CARLOS DUARTE TAVARES (APELADO)"), (38, "P. H. S. T. (APELADO)"),
               (38, "P. H. S. T. (TERCEIRO INTERESSADO)"), (253, "Outros participantes"),
               (38, "MINISTERIO PUBLICO DO DISTRITO FEDERAL E DOS"), (38, "TERRITORIOS (FISCAL DA LEI)")]:
    pg.insert_text((x, y), txt, fontsize=9)
    y += 15
pg.insert_text((270, y + 8), "Documentos", fontsize=9)
pg.insert_text((57, y + 26), "Id.  Data  Documento  Tipo", fontsize=9)
pg.insert_text((42, y + 42), "11111111  10/01/2026  Petição inicial - Mariana  Petição Inicial", fontsize=9)

paginas = [
    """EXCELENTÍSSIMO SENHOR JUIZ DE DIREITO DA VARA DE FAMÍLIA
MARIANA DE SOUZA TAVARES, brasileira, solteira, inscrita no CPF sob o nº 123.456.789-09,
RG 1.234.567 SSP/DF, residente na QNM 12 Conjunto B Casa 5, Ceilândia/DF, CEP 72215-120,
telefone (61) 99876-5432, e-mail mariana.tavares@exemplo.com, por si e representando o filho
PEDRO HENRIQUE SOUZA TAVARES, vem propor AÇÃO DE GUARDA em face de ROBERTO CARLOS
DUARTE TAVARES, brasileiro, CPF 98765432100, residente na Rua das Acácias, nº 40, Gama/DF.
O menor Pedro Henrique Souza Tavares, hoje com 9 anos, mora com a mãe. A avó materna,
Helena de Souza Rocha, ajuda nos cuidados. Roberto Tavares não visita o filho; Mariana
pede a guarda unilateral. Pedro Henrique estuda na escola do bairro.
Conta para depósito: Banco Fictício, agência 1234, conta corrente nº 56789-0.""",
    """SENTENÇA
Trata-se de ação de guarda proposta por MARIANA DE SOUZA TAVARES em face de Roberto Carlos
Duarte Tavares. O Ministério Público do Distrito Federal e dos Territórios opinou pela
procedência. Ouvida a genitora, Sra. Mariana, e o genitor, Sr. Roberto, o estudo psicossocial
recomendou a guarda compartilhada de PEDRO HENRIQUE.
Ante o exposto, JULGO PROCEDENTE o pedido. Advogada: Dra. Juliana Prado Montenegro, OAB/DF 12.345.
Gama, 10 de março de 2026. Juíza de Direito Fictícia.""",
]
for i, t in enumerate(paginas):
    pg = doc.new_page()
    y = 70
    for linha in t.split("\n"):
        pg.insert_text((57, y), linha, fontsize=11)
        y += 16
    rodape(pg, 11111111 + i, i + 1)
# página "digitalizada" (só rodapé)
pg = doc.new_page()
pg.draw_rect(fitz.Rect(60, 60, 530, 700), color=(0.6, 0.6, 0.6), fill=(0.9, 0.9, 0.9))
rodape(pg, 11111120, 1)
doc.save(saida)
print("ok", saida, doc.page_count, "páginas")
