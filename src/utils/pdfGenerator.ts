import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  Colaborador,
  ColaboradoresFilter,
  Emprestimo,
  MaterialReportGroup,
  Movimentacao,
  MovimentacoesFilter,
  Produto,
  WarehouseDB,
} from '../types/warehouse';
import {
  buildColaboradorQrPayload,
  buildProdutoQrPayload,
  generateBarcodeDataUrl,
  generateQrDataUrl,
} from './codeGenerator';
import {
  computePurchaseSuggestions,
  filterProdutosByReportGroup,
  formatCurrency,
  formatDate,
  formatDateOnly,
  formatQuantity,
  getCaComplianceStatus,
  normalizeKey,
} from './warehouseLogic';

interface PdfOptions {
  list: Movimentacao[];
  db: WarehouseDB;
  activeFilter?: MovimentacoesFilter;
  forcedColab?: Colaborador | null;
}

function drawHeader(doc: jsPDF, title: string, empresa: WarehouseDB['empresa']) {
  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFillColor(69, 8, 22);
  doc.rect(0, 0, pageWidth, 27, 'F');

  doc.setFillColor(127, 29, 29);
  doc.roundedRect(14, 5.5, 16, 16, 2, 2, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11.5);
  doc.text('R2T', 22, 15.2, { align: 'center' });

  doc.setFontSize(12);
  doc.text(title, 35, 12.2);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(203, 213, 225);
  const empresaLine = empresa.nome
    ? `${empresa.nome}${empresa.cnpj ? ` — CNPJ: ${empresa.cnpj}` : ''}`
    : 'R2T ALMOX.FSA — Gestão de Almoxarifado';
  doc.text(empresaLine.substring(0, 95), 35, 18.5);
}

function drawPageFooters(doc: jsPDF, nowIso: string) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `R2T ALMOX.FSA — Gestão de Almoxarifado — Emitido em ${formatDate(nowIso)}`,
      14,
      pageHeight - 8
    );
    doc.text(`Página ${i} de ${totalPages}`, pageWidth - 14, pageHeight - 8, { align: 'right' });
  }
}

export function generateMovimentacoesPDF({
  list,
  db,
  activeFilter,
  forcedColab = null,
}: PdfOptions): boolean {
  if (!list.length) return false;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  drawHeader(doc, 'RELATÓRIO E COMPROVANTE DE MOVIMENTAÇÃO', db.empresa);

  const uniqueColabIds = [...new Set(list.map((m) => m.colaboradorId).filter(Boolean))];
  let singleColab = forcedColab;
  if (!singleColab && uniqueColabIds.length === 1) {
    singleColab = db.colaboradores.find((c) => c.id === uniqueColabIds[0]) ?? null;
  }

  doc.setTextColor(30, 41, 59);
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  const boxHeight = singleColab ? 22 : 16;
  doc.roundedRect(14, 32, pageWidth - 28, boxHeight, 2, 2, 'FD');

  const nowIso = new Date().toISOString();
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.text('Data de Emissão:', 18, 38);
  doc.setFont('helvetica', 'normal');
  doc.text(formatDate(nowIso), 46, 38);

  doc.setFont('helvetica', 'bold');
  doc.text('Registros:', 138, 38);
  doc.setFont('helvetica', 'normal');
  doc.text(String(list.length), 156, 38);

  if (singleColab) {
    doc.setFont('helvetica', 'bold');
    doc.text('Colaborador:', 18, 44);
    doc.setFont('helvetica', 'normal');
    doc.text(`${singleColab.nome} (Matrícula: ${singleColab.matricula})`, 40, 44);

    doc.setFont('helvetica', 'bold');
    doc.text('Setor / Cargo:', 18, 50);
    doc.setFont('helvetica', 'normal');
    doc.text(`${singleColab.setor} — ${singleColab.cargo}`, 42, 50);
  } else {
    const resumo: string[] = [];
    if (activeFilter?.tipo) resumo.push(`Tipo: ${activeFilter.tipo}`);
    if (activeFilter?.materialNome) resumo.push(`Material: ${activeFilter.materialNome}`);
    if (activeFilter?.colaboradorNome) resumo.push(`Colaborador: ${activeFilter.colaboradorNome}`);
    if (activeFilter?.fornecedorNome) resumo.push(`Fornecedor: ${activeFilter.fornecedorNome}`);
    if (activeFilter?.dataInicio || activeFilter?.dataFim) {
      resumo.push(`Período: ${activeFilter.dataInicio || '...'} a ${activeFilter.dataFim || '...'}`);
    }
    if (activeFilter?.query) resumo.push(`Obs: ${activeFilter.query}`);

    doc.setFont('helvetica', 'bold');
    doc.text('Filtro Aplicado:', 18, 44);
    doc.setFont('helvetica', 'normal');
    const filtroText = resumo.length ? resumo.join(' | ') : 'Relatório Geral de Movimentações';
    doc.text(filtroText.substring(0, 95), 43, 44);
  }

  const prodMap = new Map(db.produtos.map((p) => [p.id, p]));
  const colMap = new Map(db.colaboradores.map((c) => [c.id, c]));
  const fornMap = new Map(db.fornecedores.map((f) => [f.id, f]));

  const tableRows = list.map((m) => {
    const prod = prodMap.get(m.produtoId);
    const colab = colMap.get(m.colaboradorId);
    const forn = fornMap.get(m.fornecedorId);
    const obsTexto = [forn ? forn.nome : '', m.obs || ''].filter(Boolean).join(' - ') || '-';
    return [
      formatDate(m.data),
      m.tipo,
      prod ? prod.sku : '-',
      prod ? prod.nome : 'Material Removido',
      `${formatQuantity(m.quantidade)} ${prod ? prod.unidade : ''}`.trim(),
      colab ? `${colab.nome}\n(${colab.setor})` : '-',
      obsTexto,
    ];
  });

  autoTable(doc, {
    startY: singleColab ? 59 : 53,
    head: [['Data / Hora', 'Tipo', 'SKU', 'Material', 'Qtd', 'Colaborador', 'Fornecedor / Obs']],
    body: tableRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      cellPadding: 2.5,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
    },
    headStyles: {
      fillColor: [30, 64, 175],
      textColor: 255,
      fontStyle: 'bold',
      fontSize: 8,
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 26 },
      1: { cellWidth: 15, halign: 'center' },
      2: { cellWidth: 18 },
      3: { cellWidth: 44 },
      4: { cellWidth: 18, halign: 'center', fontStyle: 'bold' },
      5: { cellWidth: 32 },
      6: { cellWidth: 'auto' },
    },
    margin: { left: 14, right: 14, bottom: 20 },
  });

  const lastTable = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable;
  let finalY = (lastTable?.finalY ?? 60) + 12;

  if (finalY + 56 > pageHeight - 14) {
    doc.addPage();
    finalY = 22;
  }

  doc.setDrawColor(203, 213, 225);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(14, finalY, pageWidth - 28, 52, 2, 2, 'FD');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(51, 65, 85);
  const termo =
    'Declaro que conferi os materiais, quantidades e especificações listadas acima, assumindo responsabilidade pelo recebimento, guarda e utilização adequada conforme os procedimentos internos.';
  doc.text(doc.splitTextToSize(termo, pageWidth - 36), 18, finalY + 7);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(
    'Local: ________________________________________     Data: ______ / ______ / __________',
    18,
    finalY + 22
  );

  const sigY = finalY + 40;
  doc.setDrawColor(71, 85, 105);
  doc.line(20, sigY, 95, sigY);
  doc.line(115, sigY, 190, sigY);

  doc.setFontSize(8);
  doc.setFont('helvetica', 'bold');
  doc.text('Assinatura do Colaborador / Recebedor', 57.5, sigY + 4.5, { align: 'center' });
  doc.text('Assinatura do Responsável (R2T ALMOX.FSA)', 152.5, sigY + 4.5, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  doc.text(
    singleColab
      ? `${singleColab.nome} — Mat. ${singleColab.matricula}`
      : 'Nome legível / Matrícula',
    57.5,
    sigY + 8.5,
    { align: 'center' }
  );
  doc.text('Carimbo / Visto R2T ALMOX.FSA', 152.5, sigY + 8.5, { align: 'center' });

  drawPageFooters(doc, nowIso);

  const suffix = singleColab ? `_${normalizeKey(singleColab.nome)}` : '';
  doc.save(`R2T_ALMOX_FSA_Comprovante_Movimentacao${suffix}_${nowIso.slice(0, 10)}.pdf`);
  return true;
}

// --- Batch Labels PDF (QR Code + Barcode) ---

export async function generateEtiquetasProdutosPDF(
  items: Array<{ produto: Produto; copies: number }>,
  empresa: WarehouseDB['empresa']
): Promise<boolean> {
  const expanded: Produto[] = [];
  for (const entry of items) {
    const count = Math.max(0, Math.min(60, Math.floor(entry.copies)));
    for (let i = 0; i < count; i++) expanded.push(entry.produto);
  }
  if (!expanded.length) return false;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const cols = 3;
  const rows = 6;
  const marginX = 8;
  const marginY = 10;
  const gapX = 3;
  const gapY = 3;
  const cardW = (210 - marginX * 2 - gapX * (cols - 1)) / cols; // ~62.6mm
  const cardH = (297 - marginY * 2 - gapY * (rows - 1)) / rows; // ~43.6mm

  const qrCache = new Map<string, string>();
  const barCache = new Map<string, string>();

  for (let idx = 0; idx < expanded.length; idx++) {
    const p = expanded[idx];
    const perPage = cols * rows;
    if (idx > 0 && idx % perPage === 0) doc.addPage();
    const slot = idx % perPage;
    const col = slot % cols;
    const row = Math.floor(slot / cols);
    const x = marginX + col * (cardW + gapX);
    const y = marginY + row * (cardH + gapY);

    let qrUrl = qrCache.get(p.id);
    if (!qrUrl) {
      qrUrl = await generateQrDataUrl(buildProdutoQrPayload(p), 200);
      qrCache.set(p.id, qrUrl);
    }

    const barVal = (p.codigoBarras || p.sku).trim();
    let barUrl = barCache.get(p.id);
    if (barUrl === undefined) {
      barUrl = generateBarcodeDataUrl(barVal, { height: 34, width: 1.5, fontSize: 10 });
      barCache.set(p.id, barUrl);
    }

    doc.setDrawColor(203, 213, 225);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(x, y, cardW, cardH, 1.5, 1.5, 'FD');

    // Header strip
    doc.setFillColor(15, 23, 42);
    doc.rect(x, y, cardW, 5.5, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.text((empresa.nome || 'R2T ALMOX.FSA').slice(0, 26).toUpperCase(), x + 2, y + 3.7);
    doc.text(p.local || p.categoria.slice(0, 8), x + cardW - 2, y + 3.7, { align: 'right' });

    // QR Code
    if (qrUrl) {
      doc.addImage(qrUrl, 'PNG', x + 2, y + 7.2, 16.5, 16.5);
    }

    // SKU & Name
    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.text(p.sku, x + 20, y + 10.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    const nameLines = doc.splitTextToSize(p.nome, cardW - 22).slice(0, 3);
    doc.text(nameLines, x + 20, y + 14.2);

    doc.setFontSize(5.8);
    doc.setTextColor(100, 116, 139);
    const meta = [p.unidade, p.validade ? `Val: ${formatDateOnly(p.validade)}` : '']
      .filter(Boolean)
      .join(' · ');
    doc.text(meta, x + 20, y + 23.2);

    // Barcode bottom
    if (barUrl) {
      doc.addImage(barUrl, 'PNG', x + 3, y + 25.5, cardW - 6, 15.5);
    }
  }

  doc.save(`R2T_ALMOX_FSA_Etiquetas_Materiais_${new Date().toISOString().slice(0, 10)}.pdf`);
  return true;
}

export async function generateCrachasColaboradoresPDF(
  colaboradores: Colaborador[],
  empresa: WarehouseDB['empresa']
): Promise<boolean> {
  if (!colaboradores.length) return false;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const cols = 2;
  const rows = 4;
  const marginX = 12;
  const marginY = 12;
  const gapX = 6;
  const gapY = 6;
  const cardW = (210 - marginX * 2 - gapX) / cols;
  const cardH = (297 - marginY * 2 - gapY * (rows - 1)) / rows;

  for (let idx = 0; idx < colaboradores.length; idx++) {
    const c = colaboradores[idx];
    const perPage = cols * rows;
    if (idx > 0 && idx % perPage === 0) doc.addPage();
    const slot = idx % perPage;
    const col = slot % cols;
    const row = Math.floor(slot / cols);
    const x = marginX + col * (cardW + gapX);
    const y = marginY + row * (cardH + gapY);

    const qrUrl = await generateQrDataUrl(buildColaboradorQrPayload(c), 220);

    doc.setDrawColor(203, 213, 225);
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(x, y, cardW, cardH, 2.5, 2.5, 'FD');

    doc.setFillColor(15, 23, 42);
    doc.rect(x, y, cardW, 11, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(empresa.nome || 'R2T ALMOX.FSA', x + 4, y + 7);
    doc.setFontSize(6.5);
    doc.text('CRACHÁ DE RETIRADA', x + cardW - 4, y + 7, { align: 'right' });

    doc.addImage(qrUrl, 'PNG', x + 5, y + 16, 32, 32);

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    const lines = doc.splitTextToSize(c.nome, cardW - 44).slice(0, 2);
    doc.text(lines, x + 41, y + 23);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(c.cargo, x + 41, y + 33);
    doc.text(`Setor: ${c.setor}`, x + 41, y + 38.5);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(37, 99, 235);
    doc.text(`Matrícula: ${c.matricula}`, x + 41, y + 45.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.5);
    doc.setTextColor(148, 163, 184);
    doc.text(`Cadastro: ${formatDateOnly(c.dataCadastro)}`, x + 5, y + cardH - 4);
    doc.text(buildColaboradorQrPayload(c), x + cardW - 5, y + cardH - 4, { align: 'right' });
  }

  doc.save(`R2T_ALMOX_FSA_Crachas_QR_${new Date().toISOString().slice(0, 10)}.pdf`);
  return true;
}

// --- Termo de Cautela / Empréstimo PDF ---

export function generateCautelaPDF(emp: Emprestimo, db: WarehouseDB): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const nowIso = new Date().toISOString();
  const prod = db.produtos.find((p) => p.id === emp.produtoId);
  const colab = db.colaboradores.find((c) => c.id === emp.colaboradorId);

  drawHeader(doc, 'TERMO DE CAUTELA E EMPRÉSTIMO DE MATERIAL', db.empresa);

  autoTable(doc, {
    startY: 36,
    head: [['Campo', 'Informação']],
    body: [
      ['Código da Cautela', emp.id],
      ['Status', emp.status],
      ['Colaborador', colab ? `${colab.nome} (Mat. ${colab.matricula})` : '-'],
      ['Setor / Cargo', colab ? `${colab.setor} — ${colab.cargo}` : '-'],
      ['Material / Equipamento', prod ? `[${prod.sku}] ${prod.nome}` : 'Material removido'],
      ['Quantidade', `${formatQuantity(emp.quantidade)} ${prod?.unidade ?? ''}`.trim()],
      ['Data de Retirada', formatDateOnly(emp.dataRetirada)],
      ['Previsão de Devolução', formatDateOnly(emp.dataPrevisao)],
      ['Data de Devolução', emp.dataDevolucao ? formatDateOnly(emp.dataDevolucao) : 'Pendente'],
      ['Observação', emp.obs || '-'],
      ['Condição na Devolução', emp.condicaoDevolucao || '-'],
    ],
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 9, cellPadding: 3.5, textColor: [30, 41, 59] },
    headStyles: { fillColor: [30, 64, 175], textColor: 255, fontStyle: 'bold' },
    columnStyles: { 0: { cellWidth: 55, fontStyle: 'bold', fillColor: [248, 250, 252] } },
    margin: { left: 14, right: 14 },
  });

  const lastY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 150) + 14;
  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  const termo =
    'Declaro ter recebido o equipamento/material descrito acima em perfeitas condições de uso, comprometendo-me a devolvê-lo na data prevista e comunicar imediatamente qualquer avaria, perda ou defeito.';
  doc.text(doc.splitTextToSize(termo, pageWidth - 28), 14, lastY);

  const sigY = lastY + 28;
  doc.setDrawColor(71, 85, 105);
  doc.line(20, sigY, 95, sigY);
  doc.line(115, sigY, 190, sigY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text(colab ? colab.nome : 'Colaborador', 57.5, sigY + 5, { align: 'center' });
  doc.text('Responsável — R2T ALMOX.FSA', 152.5, sigY + 5, { align: 'center' });

  drawPageFooters(doc, nowIso);
  doc.save(`R2T_ALMOX_FSA_Termo_Cautela_${emp.id}.pdf`);
}

// --- Pedido de Compra / Reposição PDF ---

export function generateReposicaoPDF(db: WarehouseDB): boolean {
  const suggestions = computePurchaseSuggestions(db.produtos);
  if (!suggestions.length) return false;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const nowIso = new Date().toISOString();
  drawHeader(doc, 'SOLICITAÇÃO DE COMPRA E REPOSIÇÃO DE ESTOQUE', db.empresa);

  const totalEstimado = suggestions.reduce((acc, s) => acc + s.custoEstimado, 0);

  autoTable(doc, {
    startY: 35,
    head: [['SKU', 'Material', 'Categoria', 'Saldo', 'Mín.', 'Sugestão', 'Unit.', 'Total Est.']],
    body: suggestions.map((s) => [
      s.produto.sku,
      s.produto.nome,
      s.produto.categoria,
      `${formatQuantity(s.produto.estoque)} ${s.produto.unidade}`,
      formatQuantity(s.produto.minimo),
      `${formatQuantity(s.sugerido)} ${s.produto.unidade}`,
      formatCurrency(s.produto.preco),
      formatCurrency(s.custoEstimado),
    ]),
    foot: [['', '', '', '', '', '', 'TOTAL:', formatCurrency(totalEstimado)]],
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 7.8, cellPadding: 2.5 },
    headStyles: { fillColor: [30, 64, 175], textColor: 255, fontStyle: 'bold' },
    footStyles: { fillColor: [241, 245, 249], textColor: [15, 23, 42], fontStyle: 'bold' },
    margin: { left: 14, right: 14 },
  });

  drawPageFooters(doc, nowIso);
  doc.save(`R2T_ALMOX_FSA_Sugestao_Compra_${nowIso.slice(0, 10)}.pdf`);
  return true;
}

// --- Inventário PDF ---

export function generateInventarioPDF(
  rows: Array<{ produto: Produto; contado: number | null }>,
  responsavel: string,
  obs: string,
  empresa: WarehouseDB['empresa']
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const nowIso = new Date().toISOString();
  drawHeader(doc, 'RELATÓRIO DE INVENTÁRIO E CONFERÊNCIA FÍSICA', empresa);

  doc.setFontSize(8.5);
  doc.setTextColor(51, 65, 85);
  doc.text(`Responsável: ${responsavel || 'Almoxarifado'}   ·   Emissão: ${formatDate(nowIso)}`, 14, 34);
  if (obs) doc.text(`Observação: ${obs.slice(0, 100)}`, 14, 39);

  autoTable(doc, {
    startY: obs ? 43 : 38,
    head: [['SKU', 'Material', 'Local', 'Sistema', 'Contado', 'Diferença', 'Impacto (R$)']],
    body: rows.map((r) => {
      const diff = r.contado === null ? null : r.contado - Number(r.produto.estoque);
      return [
        r.produto.sku,
        r.produto.nome,
        r.produto.local || '-',
        `${formatQuantity(r.produto.estoque)} ${r.produto.unidade}`,
        r.contado === null ? 'Pendente' : `${formatQuantity(r.contado)} ${r.produto.unidade}`,
        diff === null ? '-' : `${diff > 0 ? '+' : ''}${formatQuantity(diff)}`,
        diff === null ? '-' : formatCurrency(diff * Number(r.produto.preco || 0)),
      ];
    }),
    theme: 'grid',
    styles: { font: 'helvetica', fontSize: 7.6, cellPadding: 2.4 },
    headStyles: { fillColor: [15, 23, 42], textColor: 255, fontStyle: 'bold' },
    margin: { left: 14, right: 14 },
  });

  drawPageFooters(doc, nowIso);
  doc.save(`R2T_ALMOX_FSA_Inventario_${nowIso.slice(0, 10)}.pdf`);
}

// --- Relatório de Cadastro de Colaboradores PDF ---

export function generateColaboradoresPDF({
  list,
  db,
  activeFilter,
}: {
  list: Colaborador[];
  db: WarehouseDB;
  activeFilter?: ColaboradoresFilter;
}): boolean {
  if (!list.length) return false;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const nowIso = new Date().toISOString();

  drawHeader(doc, 'RELATÓRIO DE CADASTRO DE COLABORADORES', db.empresa);

  const ativosCount = list.filter((c) => c.status === 'Ativo').length;
  const inativosCount = list.length - ativosCount;

  const resumo: string[] = [];
  if (activeFilter?.query) resumo.push(`Busca: ${activeFilter.query}`);
  if (activeFilter?.setor) resumo.push(`Setor: ${activeFilter.setor}`);
  if (activeFilter?.status) resumo.push(`Status: ${activeFilter.status}`);

  doc.setTextColor(30, 41, 59);
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, 32, pageWidth - 28, 18, 2, 2, 'FD');

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.text('Data de Emissão:', 18, 38.5);
  doc.setFont('helvetica', 'normal');
  doc.text(formatDate(nowIso), 46, 38.5);

  doc.setFont('helvetica', 'bold');
  doc.text('Total Listado:', 115, 38.5);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `${list.length} (${ativosCount} ativos / ${inativosCount} inativos)`,
    138,
    38.5
  );

  doc.setFont('helvetica', 'bold');
  doc.text('Filtro Aplicado:', 18, 45);
  doc.setFont('helvetica', 'normal');
  const filtroTexto = resumo.length
    ? resumo.join(' | ')
    : 'Cadastro Geral de Colaboradores';
  doc.text(filtroTexto.substring(0, 95), 43, 45);

  const sorted = [...list].sort((a, b) =>
    a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' })
  );

  autoTable(doc, {
    startY: 55,
    head: [['Matrícula', 'Nome Completo', 'Setor', 'Cargo', 'Contato', 'Cadastro', 'Status']],
    body: sorted.map((c) => [
      c.matricula,
      c.nome,
      c.setor,
      c.cargo,
      c.contato || '-',
      formatDateOnly(c.dataCadastro),
      c.status,
    ]),
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.8,
      cellPadding: 2.5,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
    },
    headStyles: {
      fillColor: [30, 64, 175],
      textColor: 255,
      fontStyle: 'bold',
      fontSize: 8,
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 18, fontStyle: 'bold' },
      1: { cellWidth: 'auto' },
      2: { cellWidth: 24 },
      3: { cellWidth: 28 },
      4: { cellWidth: 25 },
      5: { cellWidth: 20, halign: 'center' },
      6: { cellWidth: 16, halign: 'center', fontStyle: 'bold' },
    },
    margin: { left: 14, right: 14, bottom: 18 },
  });

  drawPageFooters(doc, nowIso);
  doc.save(`R2T_ALMOX_FSA_Cadastro_Colaboradores_${nowIso.slice(0, 10)}.pdf`);
  return true;
}

// --- Relatórios por Grupo (EPI, EPC com CA/Validade do CA e Ferramental) ---

export function generateMaterialGroupPDF(
  group: MaterialReportGroup,
  db: WarehouseDB
): boolean {
  const items = filterProdutosByReportGroup(db.produtos, group);
  if (!items.length) return false;

  const sorted = [...items].sort((a, b) =>
    a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' })
  );
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const nowIso = new Date().toISOString();

  if (group === 'epi' || group === 'epc') {
    const labelGroup = group === 'epi' ? 'EPI' : 'EPC';
    drawHeader(doc, `RELATÓRIO DE ${labelGroup} — CA E VALIDADES DO CA`, db.empresa);

    const rowsWithCa = sorted.map((p) => ({
      produto: p,
      caInfo: getCaComplianceStatus(p),
    }));

    const totalUnidades = sorted.reduce((acc, p) => acc + Number(p.estoque || 0), 0);
    const validos = rowsWithCa.filter((r) => r.caInfo.statusKind === 'ok').length;
    const vencendo = rowsWithCa.filter((r) => r.caInfo.statusKind === 'vencendo').length;
    const irregulares = rowsWithCa.filter(
      (r) =>
        r.caInfo.statusKind === 'vencido' ||
        r.caInfo.statusKind === 'sem_ca' ||
        r.caInfo.statusKind === 'sem_validade'
    ).length;

    doc.setTextColor(30, 41, 59);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(14, 32, pageWidth - 28, 20, 2, 2, 'FD');

    doc.setFontSize(8.5);
    doc.setFont('helvetica', 'bold');
    doc.text('Data de Emissão:', 18, 38.5);
    doc.setFont('helvetica', 'normal');
    doc.text(formatDate(nowIso), 46, 38.5);

    doc.setFont('helvetica', 'bold');
    doc.text(`Total de ${labelGroup}s:`, 108, 38.5);
    doc.setFont('helvetica', 'normal');
    doc.text(`${sorted.length} itens (${formatQuantity(totalUnidades)} un)`, 134, 38.5);

    doc.setFont('helvetica', 'bold');
    doc.text('Situação dos CAs:', 18, 45.5);
    doc.setFont('helvetica', 'normal');
    doc.text(
      `Válidos: ${validos}   |   A vencer (<=30d): ${vencendo}   |   Vencidos ou pendentes: ${irregulares}`,
      49,
      45.5
    );

    autoTable(doc, {
      startY: 57,
      head: [
        [
          'SKU',
          `Descrição do ${labelGroup}`,
          'CA',
          'Validade do CA',
          'Situação CA',
          'Local',
          'Saldo',
        ],
      ],
      body: rowsWithCa.map(({ produto: p, caInfo }) => [
        p.sku,
        p.nome,
        caInfo.ca || 'Não informado',
        caInfo.validadeCa ? formatDateOnly(caInfo.validadeCa) : 'Não informada',
        caInfo.statusLabel,
        p.local || '-',
        `${formatQuantity(p.estoque)} ${p.unidade}`,
      ]),
      theme: 'grid',
      styles: {
        font: 'helvetica',
        fontSize: 7.7,
        cellPadding: 2.5,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
      },
      headStyles: {
        fillColor: [30, 64, 175],
        textColor: 255,
        fontStyle: 'bold',
        fontSize: 8,
      },
      alternateRowStyles: { fillColor: [248, 250, 252] },
      columnStyles: {
        0: { cellWidth: 19, fontStyle: 'bold' },
        1: { cellWidth: 'auto' },
        2: { cellWidth: 20, halign: 'center', fontStyle: 'bold' },
        3: { cellWidth: 28, halign: 'center' },
        4: { cellWidth: 24, halign: 'center', fontStyle: 'bold' },
        5: { cellWidth: 18 },
        6: { cellWidth: 20, halign: 'right' },
      },
      didParseCell(data) {
        if (data.section === 'body' && (data.column.index === 2 || data.column.index === 3 || data.column.index === 4)) {
          const entry = rowsWithCa[data.row.index];
          if (!entry) return;
          const kind = entry.caInfo.statusKind;
          if (kind === 'vencido' || kind === 'sem_ca') {
            data.cell.styles.textColor = [185, 28, 28];
          } else if (kind === 'vencendo' || kind === 'sem_validade') {
            data.cell.styles.textColor = [180, 83, 9];
          } else if (data.column.index === 4) {
            data.cell.styles.textColor = [4, 120, 87];
          }
        }
      },
      margin: { left: 14, right: 14, bottom: 24 },
    });

    const lastY =
      ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 70) + 8;
    if (lastY + 14 < pageHeight - 12) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(71, 85, 105);
      doc.text(
        `Nota de conformidade: Este relatório consolida os registros de ${labelGroup} com número de Certificado de Aprovação (CA) e respectiva data de validade.`,
        14,
        lastY
      );
    }

    drawPageFooters(doc, nowIso);
    doc.save(`R2T_ALMOX_FSA_Relatorio_${labelGroup}_CA_${nowIso.slice(0, 10)}.pdf`);
    return true;
  }

  // Ferramental
  drawHeader(doc, 'RELATÓRIO DE FERRAMENTAL E EQUIPAMENTOS', db.empresa);

  const openLoansMap = new Map<string, number>();
  for (const emp of db.emprestimos ?? []) {
    if (emp.status === 'Em aberto') {
      openLoansMap.set(emp.produtoId, (openLoansMap.get(emp.produtoId) ?? 0) + Number(emp.quantidade || 0));
    }
  }

  const totalUnidades = sorted.reduce((acc, p) => acc + Number(p.estoque || 0), 0);
  const totalCautela = sorted.reduce((acc, p) => acc + (openLoansMap.get(p.id) ?? 0), 0);
  const criticos = sorted.filter((p) => Number(p.estoque) <= Number(p.minimo)).length;
  const valorTotal = sorted.reduce(
    (acc, p) => acc + Number(p.estoque || 0) * Number(p.preco || 0),
    0
  );

  doc.setTextColor(30, 41, 59);
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, 32, pageWidth - 28, 20, 2, 2, 'FD');

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.text('Data de Emissão:', 18, 38.5);
  doc.setFont('helvetica', 'normal');
  doc.text(formatDate(nowIso), 46, 38.5);

  doc.setFont('helvetica', 'bold');
  doc.text('Itens Cadastrados:', 108, 38.5);
  doc.setFont('helvetica', 'normal');
  doc.text(`${sorted.length} (${formatQuantity(totalUnidades)} un em estoque)`, 139, 38.5);

  doc.setFont('helvetica', 'bold');
  doc.text('Resumo Ferramental:', 18, 45.5);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Em cautela: ${formatQuantity(totalCautela)} un   |   Estoque crítico: ${criticos}   |   Valor total: ${formatCurrency(valorTotal)}`,
    53,
    45.5
  );

  autoTable(doc, {
    startY: 57,
    head: [['SKU', 'Ferramenta / Equipamento', 'Patrimônio / Lote', 'Local', 'Saldo', 'Cautela', 'Mín.', 'Valor Total']],
    body: sorted.map((p) => {
      const emCautela = openLoansMap.get(p.id) ?? 0;
      const valItem = Number(p.estoque || 0) * Number(p.preco || 0);
      return [
        p.sku,
        p.nome,
        p.lote || '-',
        p.local || '-',
        `${formatQuantity(p.estoque)} ${p.unidade}`,
        emCautela > 0 ? `${formatQuantity(emCautela)} ${p.unidade}` : '0',
        formatQuantity(p.minimo),
        formatCurrency(valItem),
      ];
    }),
    foot: [['', '', '', '', '', '', 'TOTAL:', formatCurrency(valorTotal)]],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.7,
      cellPadding: 2.5,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
    },
    headStyles: {
      fillColor: [30, 64, 175],
      textColor: 255,
      fontStyle: 'bold',
      fontSize: 8,
    },
    footStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
    },
    alternateRowStyles: { fillColor: [248, 250, 252] },
    columnStyles: {
      0: { cellWidth: 20, fontStyle: 'bold' },
      1: { cellWidth: 'auto' },
      2: { cellWidth: 24 },
      3: { cellWidth: 18 },
      4: { cellWidth: 19, halign: 'right' },
      5: { cellWidth: 18, halign: 'center' },
      6: { cellWidth: 14, halign: 'right' },
      7: { cellWidth: 24, halign: 'right' },
    },
    didParseCell(data) {
      if (data.section === 'body' && data.column.index === 4) {
        const p = sorted[data.row.index];
        if (p && Number(p.estoque) <= Number(p.minimo)) {
          data.cell.styles.textColor = [185, 28, 28];
          data.cell.styles.fontStyle = 'bold';
        }
      }
    },
    margin: { left: 14, right: 14, bottom: 20 },
  });

  drawPageFooters(doc, nowIso);
  doc.save(`R2T_ALMOX_FSA_Relatorio_Ferramental_${nowIso.slice(0, 10)}.pdf`);
  return true;
}

