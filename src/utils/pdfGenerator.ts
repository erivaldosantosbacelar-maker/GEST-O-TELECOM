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
  buildMaterialReportByColaborador,
  classifyMaterialReportGroup,
  computePurchaseSuggestions,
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

  type MovBucketKey = 'epi' | 'epc' | 'ferramental' | 'outros';
  const buckets: Record<MovBucketKey, Movimentacao[]> = {
    epi: [],
    epc: [],
    ferramental: [],
    outros: [],
  };

  for (const m of list) {
    const prod = prodMap.get(m.produtoId);
    const grp = prod ? classifyMaterialReportGroup(prod) : null;
    if (grp === 'epi') buckets.epi.push(m);
    else if (grp === 'epc') buckets.epc.push(m);
    else if (grp === 'ferramental') buckets.ferramental.push(m);
    else buckets.outros.push(m);
  }

  const sectionSpecs: Array<{
    key: MovBucketKey;
    title: string;
    accent: [number, number, number];
  }> = [
    { key: 'epi', title: 'CATEGORIA: EPI — EQUIPAMENTOS DE PROTEÇÃO INDIVIDUAL (CA E VALIDADE)', accent: [127, 29, 29] },
    { key: 'epc', title: 'CATEGORIA: EPC — EQUIPAMENTOS DE PROTEÇÃO COLETIVA (CA E VALIDADE)', accent: [153, 27, 27] },
    { key: 'ferramental', title: 'CATEGORIA: FERRAMENTAL E EQUIPAMENTOS', accent: [30, 64, 175] },
    { key: 'outros', title: 'DEMAIS CATEGORIAS DE MATERIAIS', accent: [51, 65, 85] },
  ];

  const activeSections = sectionSpecs.filter((s) => buckets[s.key].length > 0);

  // Add category breakdown strip right above tables
  let cursorY = singleColab ? 58 : 52;
  doc.setFontSize(7.8);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(51, 65, 85);
  const summaryParts = [
    buckets.epi.length ? `EPI: ${buckets.epi.length}` : '',
    buckets.epc.length ? `EPC: ${buckets.epc.length}` : '',
    buckets.ferramental.length ? `Ferramental: ${buckets.ferramental.length}` : '',
    buckets.outros.length ? `Demais categorias: ${buckets.outros.length}` : '',
  ].filter(Boolean);
  doc.text(`Categorias no relatório: ${summaryParts.join('   |   ')}`, 14, cursorY);
  cursorY += 5;

  activeSections.forEach((sec, idx) => {
    const rows = buckets[sec.key];
    if (idx > 0 && cursorY + 34 > pageHeight - 20) {
      doc.addPage();
      cursorY = 18;
    }

    // Category Section Banner
    doc.setFillColor(241, 245, 249);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(14, cursorY, pageWidth - 28, 8, 1, 1, 'FD');
    doc.setFillColor(...sec.accent);
    doc.rect(14, cursorY, 3, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text(`${sec.title} (${rows.length})`, 19, cursorY + 5.3);

    const startY = cursorY + 10;

    if (sec.key === 'epi' || sec.key === 'epc') {
      const caInfos = rows.map((m) => {
        const prod = prodMap.get(m.produtoId);
        return prod ? getCaComplianceStatus(prod) : getCaComplianceStatus({});
      });
      autoTable(doc, {
        startY,
        head: [['Data / Hora', 'Tipo', 'SKU', 'Material / Categoria', 'CA', 'Validade do CA', 'Qtd', 'Colaborador / Obs']],
        body: rows.map((m, rIdx) => {
          const prod = prodMap.get(m.produtoId);
          const colab = colMap.get(m.colaboradorId);
          const forn = fornMap.get(m.fornecedorId);
          const caInfo = caInfos[rIdx];
          const extra = [colab ? colab.nome : '', forn ? forn.nome : '', m.obs || '']
            .filter(Boolean)
            .join(' · ') || '-';
          return [
            formatDate(m.data),
            m.tipo,
            prod ? prod.sku : '-',
            prod ? `${prod.nome}\n[${prod.categoria}]` : 'Material Removido',
            caInfo.ca || 'Não inf.',
            caInfo.validadeCa ? formatDateOnly(caInfo.validadeCa) : 'Não inf.',
            `${formatQuantity(m.quantidade)} ${prod ? prod.unidade : ''}`.trim(),
            extra,
          ];
        }),
        theme: 'grid',
        styles: {
          font: 'helvetica',
          fontSize: 7.2,
          cellPadding: 2,
          textColor: [30, 41, 59],
          lineColor: [226, 232, 240],
        },
        headStyles: {
          fillColor: sec.accent,
          textColor: 255,
          fontStyle: 'bold',
          fontSize: 7.3,
        },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        columnStyles: {
          0: { cellWidth: 23 },
          1: { cellWidth: 13, halign: 'center' },
          2: { cellWidth: 16, fontStyle: 'bold' },
          3: { cellWidth: 'auto' },
          4: { cellWidth: 16, halign: 'center', fontStyle: 'bold' },
          5: { cellWidth: 27, halign: 'center' },
          6: { cellWidth: 16, halign: 'right', fontStyle: 'bold' },
          7: { cellWidth: 32 },
        },
        didParseCell(data) {
          if (data.section === 'body' && (data.column.index === 4 || data.column.index === 5)) {
            const info = caInfos[data.row.index];
            if (!info) return;
            if (info.statusKind === 'vencido' || info.statusKind === 'sem_ca') {
              data.cell.styles.textColor = [185, 28, 28];
            } else if (info.statusKind === 'vencendo' || info.statusKind === 'sem_validade') {
              data.cell.styles.textColor = [180, 83, 9];
            }
          }
        },
        margin: { left: 14, right: 14, bottom: 20 },
      });
    } else {
      const caInfos = rows.map((m) => {
        const prod = prodMap.get(m.produtoId);
        return prod ? getCaComplianceStatus(prod) : getCaComplianceStatus({});
      });
      autoTable(doc, {
        startY,
        head: [
          [
            'Data / Hora',
            'Tipo',
            'Categoria',
            'SKU',
            'Material',
            'CA',
            'Validade do CA',
            'Qtd',
            'Colaborador / Obs',
          ],
        ],
        body: rows.map((m, rIdx) => {
          const prod = prodMap.get(m.produtoId);
          const colab = colMap.get(m.colaboradorId);
          const forn = fornMap.get(m.fornecedorId);
          const caInfo = caInfos[rIdx];
          const emptyCaLabel = sec.key === 'outros' ? 'Não inf.' : '-';
          const obsTexto =
            [colab ? colab.nome : '', forn ? forn.nome : '', m.obs || '']
              .filter(Boolean)
              .join(' · ') || '-';
          return [
            formatDate(m.data),
            m.tipo,
            prod ? prod.categoria : '-',
            prod ? prod.sku : '-',
            prod ? prod.nome : 'Material Removido',
            caInfo.ca || emptyCaLabel,
            caInfo.validadeCa ? formatDateOnly(caInfo.validadeCa) : emptyCaLabel,
            `${formatQuantity(m.quantidade)} ${prod ? prod.unidade : ''}`.trim(),
            obsTexto,
          ];
        }),
        theme: 'grid',
        styles: {
          font: 'helvetica',
          fontSize: 7.1,
          cellPadding: 1.9,
          textColor: [30, 41, 59],
          lineColor: [226, 232, 240],
        },
        headStyles: {
          fillColor: sec.accent,
          textColor: 255,
          fontStyle: 'bold',
          fontSize: 7.2,
        },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        columnStyles: {
          0: { cellWidth: 21 },
          1: { cellWidth: 12, halign: 'center' },
          2: { cellWidth: 20, fontStyle: 'bold' },
          3: { cellWidth: 15 },
          4: { cellWidth: 'auto' },
          5: { cellWidth: 16, halign: 'center', fontStyle: 'bold' },
          6: { cellWidth: 23, halign: 'center' },
          7: { cellWidth: 15, halign: 'right', fontStyle: 'bold' },
          8: { cellWidth: 27 },
        },
        didParseCell(data) {
          if (data.section === 'body' && (data.column.index === 5 || data.column.index === 6)) {
            const info = caInfos[data.row.index];
            if (!info) return;
            if (info.statusKind === 'vencido') {
              data.cell.styles.textColor = [185, 28, 28];
            } else if (
              info.statusKind === 'vencendo' ||
              (info.ca && info.statusKind === 'sem_validade')
            ) {
              data.cell.styles.textColor = [180, 83, 9];
            } else if (!info.ca && !info.validadeCa) {
              data.cell.styles.textColor = [100, 116, 139];
            }
          }
        },
        margin: { left: 14, right: 14, bottom: 20 },
      });
    }

    const lastTable = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable;
    cursorY = (lastTable?.finalY ?? startY + 20) + 6;
  });

  let finalY = cursorY + 4;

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

  const prodCa = prod ? getCaComplianceStatus(prod) : null;
  const prodGroup = prod ? classifyMaterialReportGroup(prod) : null;
  const cautelaBody: Array<[string, string]> = [
    ['Código da Cautela', emp.id],
    ['Status', emp.status],
    ['Colaborador', colab ? `${colab.nome} (Mat. ${colab.matricula})` : '-'],
    ['Setor / Cargo', colab ? `${colab.setor} — ${colab.cargo}` : '-'],
    ['Material / Equipamento', prod ? `[${prod.sku}] ${prod.nome}` : 'Material removido'],
    ...(prodCa && (prodCa.ca || prodCa.validadeCa || prodGroup === 'epi' || prodGroup === 'epc')
      ? [
          [
            'CA / Validade do CA',
            `${prodCa.ca ? `CA ${prodCa.ca}` : 'Não informado'} — Val.: ${
              prodCa.validadeCa ? formatDateOnly(prodCa.validadeCa) : 'Não informada'
            }`,
          ] as [string, string],
        ]
      : []),
    ['Quantidade', `${formatQuantity(emp.quantidade)} ${prod?.unidade ?? ''}`.trim()],
    ['Data de Retirada', formatDateOnly(emp.dataRetirada)],
    ['Previsão de Devolução', formatDateOnly(emp.dataPrevisao)],
    ['Data de Devolução', emp.dataDevolucao ? formatDateOnly(emp.dataDevolucao) : 'Pendente'],
    ['Observação', emp.obs || '-'],
    ['Condição na Devolução', emp.condicaoDevolucao || '-'],
  ];

  autoTable(doc, {
    startY: 36,
    head: [['Campo', 'Informação']],
    body: cautelaBody,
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

// --- Relatórios por Colaborador (EPI, EPC com CA/Validade do CA e Ferramental) ---

export function generateMaterialGroupPDF(
  group: MaterialReportGroup,
  db: WarehouseDB,
  opts?: { colaboradorIds?: string[]; movimentacaoIds?: string[] }
): boolean {
  const sections = buildMaterialReportByColaborador(db, group, {
    colaboradorIds: opts?.colaboradorIds,
    movimentacaoIds: opts?.movimentacaoIds,
  });
  if (!sections.length) return false;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const nowIso = new Date().toISOString();
  const labelMap: Record<MaterialReportGroup, string> = {
    epi: 'EPI',
    epc: 'EPC',
    ferramental: 'Ferramental',
  };
  const labelGroup = labelMap[group];
  const isCaGroup = group === 'epi' || group === 'epc';

  drawHeader(
    doc,
    isCaGroup
      ? `RELATÓRIO DE ${labelGroup} POR COLABORADOR — CA E VALIDADES DO CA`
      : 'RELATÓRIO DE FERRAMENTAL POR COLABORADOR',
    db.empresa
  );

  const allEntries = sections.flatMap((s) => s.entries);
  const totalQtd = sections.reduce((acc, s) => acc + s.totalQuantidade, 0);

  doc.setTextColor(30, 41, 59);
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(14, 32, pageWidth - 28, 19, 2, 2, 'FD');

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.text('Data de Emissão:', 18, 38.5);
  doc.setFont('helvetica', 'normal');
  doc.text(formatDate(nowIso), 46, 38.5);

  doc.setFont('helvetica', 'bold');
  doc.text('Colaboradores:', 108, 38.5);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `${sections.length} (${allEntries.length} ${allEntries.length === 1 ? 'registro' : 'registros'} / ${formatQuantity(totalQtd)} un)`,
    133,
    38.5
  );

  if (isCaGroup) {
    const validos = allEntries.filter((e) => e.caCompliance.statusKind === 'ok').length;
    const vencendo = allEntries.filter((e) => e.caCompliance.statusKind === 'vencendo').length;
    const irregulares = allEntries.filter(
      (e) =>
        e.caCompliance.statusKind === 'vencido' ||
        e.caCompliance.statusKind === 'sem_ca' ||
        e.caCompliance.statusKind === 'sem_validade'
    ).length;
    doc.setFont('helvetica', 'bold');
    doc.text('Conformidade CA:', 18, 45.5);
    doc.setFont('helvetica', 'normal');
    doc.text(
      `Válidos: ${validos}   |   A vencer (<=30d): ${vencendo}   |   Vencidos ou pendentes: ${irregulares}`,
      49,
      45.5
    );
  } else {
    const emAberto = allEntries.filter((e) => e.statusLabel.startsWith('Em aberto')).length;
    const atrasados = allEntries.filter((e) => e.statusLabel.startsWith('Atrasado')).length;
    const devolvidos = allEntries.filter((e) => e.statusLabel.startsWith('Devolvido')).length;
    const saidas = allEntries.filter((e) => e.sourceKind === 'Saída').length;
    doc.setFont('helvetica', 'bold');
    doc.text('Resumo por Uso:', 18, 45.5);
    doc.setFont('helvetica', 'normal');
    doc.text(
      `Saídas: ${saidas}   |   Em aberto: ${emAberto}   |   Atrasados: ${atrasados}   |   Devolvidos: ${devolvidos}`,
      48,
      45.5
    );
  }

  let cursorY = 56;

  sections.forEach((sec, idx) => {
    const c = sec.colaborador;
    if (idx > 0 && cursorY + 56 > pageHeight - 16) {
      doc.addPage();
      cursorY = 18;
    }

    // Collaborator Section Banner
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(14, cursorY, pageWidth - 28, 15, 1.5, 1.5, 'FD');

    doc.setFillColor(127, 29, 29);
    doc.rect(14, cursorY, 3, 15, 'F');

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.text(`${c.nome} — Matrícula: ${c.matricula}`, 20, cursorY + 5.6);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `Setor: ${c.setor}   |   Cargo: ${c.cargo}   |   Status: ${c.status}   |   Itens: ${sec.totalItens} (${formatQuantity(sec.totalQuantidade)} un)`,
      20,
      cursorY + 11.4
    );

    if (isCaGroup) {
      autoTable(doc, {
        startY: cursorY + 17,
        head: [
          [
            'Data',
            'SKU',
            `Descrição do ${labelGroup}`,
            'CA',
            'Validade do CA',
            'Situação CA',
            'Qtd',
            'Situação / Obs',
          ],
        ],
        body: sec.entries.map((entry) => [
          entry.dateDisplay,
          entry.sku,
          `${entry.produtoNome}\n[${entry.categoria}]`,
          entry.caCompliance.ca || 'Não informado',
          entry.caCompliance.validadeCa
            ? formatDateOnly(entry.caCompliance.validadeCa)
            : 'Não informada',
          entry.caCompliance.statusLabel,
          `${formatQuantity(entry.quantidade)} ${entry.unidade}`,
          entry.sourceKind === 'Empréstimo'
            ? `${entry.statusLabel}${entry.obs && entry.obs !== '-' ? ` · ${entry.obs}` : ''}`
            : entry.obs,
        ]),
        theme: 'grid',
        styles: {
          font: 'helvetica',
          fontSize: 7.4,
          cellPadding: 2.2,
          textColor: [30, 41, 59],
          lineColor: [226, 232, 240],
        },
        headStyles: {
          fillColor: [30, 64, 175],
          textColor: 255,
          fontStyle: 'bold',
          fontSize: 7.5,
        },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        columnStyles: {
          0: { cellWidth: 19, halign: 'center' },
          1: { cellWidth: 17, fontStyle: 'bold' },
          2: { cellWidth: 'auto' },
          3: { cellWidth: 17, halign: 'center', fontStyle: 'bold' },
          4: { cellWidth: 27, halign: 'center' },
          5: { cellWidth: 22, halign: 'center', fontStyle: 'bold' },
          6: { cellWidth: 16, halign: 'right' },
          7: { cellWidth: 26 },
        },
        didParseCell(data) {
          if (
            data.section === 'body' &&
            (data.column.index === 3 || data.column.index === 4 || data.column.index === 5)
          ) {
            const entry = sec.entries[data.row.index];
            if (!entry) return;
            const kind = entry.caCompliance.statusKind;
            if (kind === 'vencido' || kind === 'sem_ca') {
              data.cell.styles.textColor = [185, 28, 28];
            } else if (kind === 'vencendo' || kind === 'sem_validade') {
              data.cell.styles.textColor = [180, 83, 9];
            } else if (data.column.index === 5) {
              data.cell.styles.textColor = [4, 120, 87];
            }
          }
        },
        margin: { left: 14, right: 14, bottom: 20 },
      });
    } else {
      autoTable(doc, {
        startY: cursorY + 17,
        head: [
          [
            'Retirada',
            'SKU',
            'Ferramenta / Equipamento',
            'Patrimônio / Lote',
            'Qtd',
            'Situação / Prev.',
            'Obs',
          ],
        ],
        body: sec.entries.map((entry) => [
          entry.dateDisplay,
          entry.sku,
          `${entry.produtoNome}\n[${entry.categoria}]${
            entry.caCompliance.ca || entry.caCompliance.validadeCa
              ? ` · CA ${entry.caCompliance.ca || 'Não inf.'}${
                  entry.caCompliance.validadeCa
                    ? ` (Val. ${formatDateOnly(entry.caCompliance.validadeCa)})`
                    : ''
                }`
              : ''
          }`,
          entry.lote,
          `${formatQuantity(entry.quantidade)} ${entry.unidade}`,
          entry.statusLabel,
          entry.obs,
        ]),
        theme: 'grid',
        styles: {
          font: 'helvetica',
          fontSize: 7.5,
          cellPadding: 2.3,
          textColor: [30, 41, 59],
          lineColor: [226, 232, 240],
        },
        headStyles: {
          fillColor: [30, 64, 175],
          textColor: 255,
          fontStyle: 'bold',
          fontSize: 7.8,
        },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        columnStyles: {
          0: { cellWidth: 19, halign: 'center' },
          1: { cellWidth: 18, fontStyle: 'bold' },
          2: { cellWidth: 'auto' },
          3: { cellWidth: 24 },
          4: { cellWidth: 16, halign: 'right', fontStyle: 'bold' },
          5: { cellWidth: 32 },
          6: { cellWidth: 32 },
        },
        didParseCell(data) {
          if (data.section === 'body' && data.column.index === 5) {
            const val = String(data.cell.raw ?? '');
            if (val.startsWith('Atrasado')) {
              data.cell.styles.textColor = [185, 28, 28];
              data.cell.styles.fontStyle = 'bold';
            } else if (val.startsWith('Em aberto')) {
              data.cell.styles.textColor = [180, 83, 9];
              data.cell.styles.fontStyle = 'bold';
            } else if (val.startsWith('Devolvido') || val === 'Entregue') {
              data.cell.styles.textColor = [4, 120, 87];
            }
          }
        },
        margin: { left: 14, right: 14, bottom: 20 },
      });
    }

    const lastY =
      (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ??
      cursorY + 32;

    let sigBoxY = lastY + 4;
    if (sigBoxY + 25 > pageHeight - 14) {
      doc.addPage();
      sigBoxY = 18;
    }

    doc.setDrawColor(226, 232, 240);
    doc.setFillColor(250, 250, 252);
    doc.roundedRect(14, sigBoxY, pageWidth - 28, 23, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(71, 85, 105);
    const declText = isCaGroup
      ? `Declaro ter recebido os itens de ${labelGroup} acima listados, com respectivo CA e orientação de uso e conservação.`
      : 'Declaro ter retirado as ferramentas/equipamentos acima listados e me responsabilizo por sua guarda e devolução.';
    doc.text(declText, 18, sigBoxY + 5.2);

    const lineY = sigBoxY + 15.5;
    doc.setDrawColor(100, 116, 139);
    doc.line(22, lineY, 96, lineY);
    doc.line(114, lineY, 188, lineY);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(30, 41, 59);
    doc.text(`${c.nome} (Mat. ${c.matricula})`, 59, lineY + 3.8, { align: 'center' });
    doc.text('Responsável — R2T ALMOX.FSA', 151, lineY + 3.8, { align: 'center' });

    cursorY = sigBoxY + 23 + 8;
  });

  drawPageFooters(doc, nowIso);
  const singleMode =
    sections.length === 1 && opts?.colaboradorIds?.length === 1;
  const fileName = singleMode
    ? `R2T_ALMOX_FSA_Relatorio_${labelGroup}_${normalizeKey(sections[0].colaborador.nome)}_${nowIso.slice(0, 10)}.pdf`
    : `R2T_ALMOX_FSA_Relatorio_${labelGroup}_Por_Colaborador_${nowIso.slice(0, 10)}.pdf`;
  doc.save(fileName);
  return true;
}

