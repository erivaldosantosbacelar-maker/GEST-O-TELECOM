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
import { R2_LOGO_PNG_DATA_URL } from './r2LogoData';
import type { ColaboradorMaterialReportEntry } from './warehouseLogic';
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

function drawPageFooters(doc: jsPDF, nowIso: string, fromPage = 1) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const totalPages = doc.getNumberOfPages();
  for (let i = fromPage; i <= totalPages; i++) {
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

interface SesmetFor001PageOptions {
  colaborador: Colaborador;
  entries: ColaboradorMaterialReportEntry[];
  documentTitle?: string;
  titleText?: string;
  itemColumnLabel?: string;
  empresa: WarehouseDB['empresa'];
  nowIso: string;
  startOnNewPage?: boolean;
}

function drawSesmetFor001FooterRange(
  doc: jsPDF,
  fromPage: number,
  toPage: number,
  empresa: WarehouseDB['empresa'],
  nowIso: string
) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const totalPages = doc.getNumberOfPages();
  for (let i = fromPage; i <= toPage; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(100, 116, 139);
    const leftText = `${empresa.nome ? `${empresa.nome} - ` : ''}Emitido em ${formatDate(nowIso)} - Página ${i} de ${totalPages}`;
    doc.text(leftText, 10, pageHeight - 8);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(15, 23, 42);
    doc.text('FOR_001: Controle de Fornecimento de EPI', pageWidth - 10, pageHeight - 10.2, {
      align: 'right',
    });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(6.8);
    doc.setTextColor(71, 85, 105);
    doc.text('11/2/2026 – REV: 00', pageWidth - 10, pageHeight - 6.6, { align: 'right' });
  }
}

function drawSesmetFor001Page(
  doc: jsPDF,
  {
    colaborador,
    entries,
    documentTitle = 'FICHA DE SEGURANÇA SESMT 2026',
    titleText = "CONTROLE DE FORNECIMENTO DE EPI's",
    itemColumnLabel = 'EPI FORNECIDO',
    empresa,
    nowIso,
    startOnNewPage = false,
  }: SesmetFor001PageOptions
) {
  if (startOnNewPage) {
    doc.addPage();
  }

  const marginX = 10;
  const contentW = 190; // A4 210mm - 20mm margins

  // Clean white header box (no background color) with R2 Telecomunicações logo and centered titles
  const headerY = 8;
  const headerH = 14.5;
  doc.setDrawColor(51, 65, 85);
  doc.setLineWidth(0.35);
  doc.rect(marginX, headerY, contentW, headerH, 'D');

  // R2 Telecomunicações logo on left (96x61 aspect ratio preserved -> 18.9 x 12.0 mm)
  doc.addImage(R2_LOGO_PNG_DATA_URL, 'PNG', marginX + 2.5, headerY + 1.25, 18.9, 12.0);

  // Center Document Title & Form Title
  const centerX = marginX + contentW / 2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.0);
  doc.setTextColor(15, 23, 42);
  doc.text(documentTitle, centerX, headerY + 5.6, { align: 'center' });

  doc.setFontSize(11.3);
  doc.setTextColor(15, 23, 42);
  doc.text(titleText, centerX, headerY + 11.6, { align: 'center' });

  // Collaborator info grid (2 rows matching FOR_001 lines 4-5)
  doc.setDrawColor(51, 65, 85);
  doc.setLineWidth(0.25);
  const row1Y = 24.2;
  const rowH = 6.2;

  // Row 1: NOME | Matrícula | Função
  doc.rect(10, row1Y, 92, rowH, 'D');
  doc.rect(102, row1Y, 38, rowH, 'D');
  doc.rect(140, row1Y, 60, rowH, 'D');

  const fitOneLine = (text: string, maxW: number): string => {
    if (!text) return '';
    return String(doc.splitTextToSize(text, maxW)[0] ?? '');
  };

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.3);
  doc.setTextColor(15, 23, 42);
  doc.text('NOME:', 11.8, row1Y + 4.2);
  doc.setFont('helvetica', 'normal');
  doc.text(fitOneLine(colaborador.nome.toUpperCase(), 77), 22.5, row1Y + 4.2);

  doc.setFont('helvetica', 'bold');
  doc.text('Matrícula:', 103.8, row1Y + 4.2);
  doc.setFont('helvetica', 'normal');
  doc.text(fitOneLine(colaborador.matricula || '-', 19), 119.5, row1Y + 4.2);

  doc.setFont('helvetica', 'bold');
  doc.text('Função:', 141.8, row1Y + 4.2);
  doc.setFont('helvetica', 'normal');
  doc.text(fitOneLine((colaborador.cargo || '-').toUpperCase(), 44), 154, row1Y + 4.2);

  // Row 2: Nº. Botina | Nº. Calça | Nº. Camisa | Data Demissão
  const row2Y = row1Y + rowH;
  doc.rect(10, row2Y, 45, rowH, 'D');
  doc.rect(55, row2Y, 45, rowH, 'D');
  doc.rect(100, row2Y, 45, rowH, 'D');
  doc.rect(145, row2Y, 55, rowH, 'D');

  doc.setFont('helvetica', 'bold');
  doc.text('Nº. Botina:', 11.8, row2Y + 4.2);
  doc.setFont('helvetica', 'normal');
  doc.text(fitOneLine(colaborador.numBotina || '', 25), 28, row2Y + 4.2);

  doc.setFont('helvetica', 'bold');
  doc.text('Nº. Calça:', 56.8, row2Y + 4.2);
  doc.setFont('helvetica', 'normal');
  doc.text(fitOneLine(colaborador.numCalca || '', 25.5), 72.5, row2Y + 4.2);

  doc.setFont('helvetica', 'bold');
  doc.text('Nº. Camisa:', 101.8, row2Y + 4.2);
  doc.setFont('helvetica', 'normal');
  doc.text(fitOneLine(colaborador.numCamisa || '', 23), 120, row2Y + 4.2);

  doc.setFont('helvetica', 'bold');
  doc.text('Data Demissão:', 146.8, row2Y + 4.2);
  doc.setFont('helvetica', 'normal');
  doc.text(
    fitOneLine(colaborador.dataDemissao ? formatDateOnly(colaborador.dataDemissao) : '', 27),
    170.5,
    row2Y + 4.2
  );

  // TERMO DE RESPONSABILIDADE
  const termoHeaderY = row2Y + rowH + 2;
  doc.setDrawColor(51, 65, 85);
  doc.rect(marginX, termoHeaderY, contentW, 5.4, 'D');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text('TERMO DE RESPONSABILIDADE', marginX + contentW / 2, termoHeaderY + 3.8, {
    align: 'center',
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.7);
  doc.setTextColor(30, 41, 59);
  const textMaxW = contentW - 5;
  const lineStep = 2.85;

  const p1 = doc.splitTextToSize(
    'Declaro, para os efeitos legais, que recebi os Equipamentos de Proteção Individual relacionados abaixo, e no verso desta ficha e estou ciente das obrigações constantes na NR-6 da Portaria N.º 3.214/78 (complemento do Capítulo V, Título II da lei nº 6514/77 da CLT) do Ministério do Trabalho e em especial o Subitem 6.7.1, que determina:',
    textMaxW
  );
  const subitems = [
    '1 - Usá-lo apenas para o fim que se destinam;',
    '2 – Responsabilizar-se pela guarda e preservação;',
    '3 – Comunicar qualquer alteração que os torne impróprios para o uso;',
  ];
  const p2 = doc.splitTextToSize(
    "Declaro também, que me encontro ciente e coloco minha anuência à disposição do Art. 462 / Parágrafo 10 da CLT, autorizando o desconto proporcional ao custo da reparação do dano que eventualmente vier a provocar nos EPI's, em razão do mau uso, já que atesto tê-los recebido em perfeitas condições de uso; e da disposição legal constante na NR-1 / subitem 1.8.1, de que constitui ato faltoso a recusa injustificada ao uso do EPI ora fornecido pela Empresa, nos locais determinados de acordo com as normas vigentes, incorrendo nas penalidades da lei.",
    textMaxW
  );
  const p3 = doc.splitTextToSize(
    'Declaro ainda, ter recebido os treinamentos necessários para perfeita/correta utilização dos equipamentos abaixo e no verso recebido.',
    textMaxW
  );

  const totalTermoLines = p1.length + subitems.length + p2.length + p3.length;
  const termoBodyY = termoHeaderY + 5.4;
  const sigAreaH = 14.0;
  const termoBodyH = totalTermoLines * lineStep + 4.5 + sigAreaH;
  doc.rect(marginX, termoBodyY, contentW, termoBodyH, 'D');

  let ty = termoBodyY + 3.6;
  for (const line of p1) {
    doc.text(line, marginX + 2.5, ty);
    ty += lineStep;
  }
  for (const line of subitems) {
    doc.text(line, marginX + 4.5, ty);
    ty += lineStep;
  }
  for (const line of p2) {
    doc.text(line, marginX + 2.5, ty);
    ty += lineStep;
  }
  for (const line of p3) {
    doc.text(line, marginX + 2.5, ty);
    ty += lineStep;
  }

  // Signature, Date/Time and Matrícula fields inside TERMO DE RESPONSABILIDADE
  const termoSigLineY = termoBodyY + termoBodyH - 7.0;
  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.22);

  // Left: Data / Hora and Matrícula
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(15, 23, 42);
  doc.text('Data / Hora:', marginX + 2.5, termoSigLineY - 0.5);
  doc.setFont('helvetica', 'normal');
  doc.text('______ / ______ / __________   ______ : ______', marginX + 18.5, termoSigLineY - 0.5);

  doc.setFont('helvetica', 'bold');
  doc.text('Matrícula:', marginX + 2.5, termoSigLineY + 4.2);
  doc.setFont('helvetica', 'normal');
  doc.text(
    fitOneLine(colaborador.matricula || '______________', 45),
    marginX + 16.5,
    termoSigLineY + 4.2
  );

  // Right: Collaborator signature line + Name & Matrícula caption
  const sigX1 = marginX + 90;
  const sigX2 = marginX + contentW - 4;
  const sigMidX = (sigX1 + sigX2) / 2;
  doc.setDrawColor(51, 65, 85);
  doc.line(sigX1, termoSigLineY, sigX2, termoSigLineY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.8);
  doc.setTextColor(15, 23, 42);
  doc.text('Assinatura do Colaborador', sigMidX, termoSigLineY + 3.2, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.4);
  doc.setTextColor(51, 65, 85);
  const sigCaption = `${colaborador.nome.toUpperCase()} — Matrícula: ${colaborador.matricula || '-'}`;
  doc.text(fitOneLine(sigCaption, sigX2 - sigX1), sigMidX, termoSigLineY + 6.0, {
    align: 'center',
  });

  // CÓDIGO DE MOTIVOS
  const motivosY = termoBodyY + termoBodyH + 2;
  doc.setDrawColor(51, 65, 85);
  doc.rect(marginX, motivosY, contentW, 5, 'D');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.6);
  doc.setTextColor(15, 23, 42);
  doc.text('CÓDIGO DE MOTIVOS', marginX + contentW / 2, motivosY + 3.5, { align: 'center' });

  const motivosBodyY = motivosY + 5;
  doc.setDrawColor(51, 65, 85);
  doc.rect(marginX, motivosBodyY, contentW, 9.8, 'D');
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.7);
  doc.setTextColor(30, 41, 59);
  doc.text('01. Desgaste Normal', 12, motivosBodyY + 3.9);
  doc.text('03. Material de Má Qualidade', 54, motivosBodyY + 3.9);
  doc.text('05. Extravio/Mau Uso', 108, motivosBodyY + 3.9);
  doc.text('07. Acidente', 158, motivosBodyY + 3.9);

  doc.text('02. Entrega Epi e Epc', 12, motivosBodyY + 8.1);
  doc.text('04. Final de Estágio/Demissão', 54, motivosBodyY + 8.1);
  doc.text('06. Mudança de Posto de Trabalho', 108, motivosBodyY + 8.1);

  // PROTOCOLO EPI/EPC Table (minimum 13 ruled rows matching template rows 36-48)
  const minRows = 13;
  const totalRows = Math.max(minRows, entries.length);
  const bodyRows: string[][] = [];

  for (let r = 0; r < totalRows; r++) {
    const entry = entries[r];
    if (!entry) {
      bodyRows.push(['', '', '', '', '', '', '', '', '']);
      continue;
    }
    const valStr = entry.caCompliance.validadeCa
      ? `${formatDateOnly(entry.caCompliance.validadeCa)}\n${entry.caCompliance.previsaoLabel}`
      : 'Não inf.\nSem previsão';
    bodyRows.push([
      entry.dateDisplay,
      formatQuantity(entry.quantidade),
      entry.produtoNome.toUpperCase(),
      entry.caCompliance.ca || 'Não inf.',
      entry.motivo || 'ENTREGA',
      '',
      valStr,
      '',
      entry.motivoDevolucao || '',
    ]);
  }

  autoTable(doc, {
    startY: motivosBodyY + 12,
    head: [
      [
        {
          content: '',
          colSpan: 6,
          styles: {
            fillColor: [255, 255, 255],
            lineWidth: 0,
            cellPadding: 0.4,
          },
        },
        {
          content: 'PROTOCOLO EPI/EPC',
          colSpan: 3,
          styles: {
            halign: 'center',
            fillColor: [255, 255, 255],
            textColor: [15, 23, 42],
            fontStyle: 'bold',
            fontSize: 7.2,
            lineWidth: 0.25,
            lineColor: [51, 65, 85],
          },
        },
      ],
      [
        'DATA',
        'QTD',
        itemColumnLabel,
        'CA',
        'Motivo',
        'Assinatura',
        'Validade',
        'Assinatura',
        'Motivo',
      ],
    ],
    body: bodyRows,
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 6.7,
      cellPadding: 1.6,
      minCellHeight: 9.8,
      valign: 'middle',
      textColor: [15, 23, 42],
      lineColor: [51, 65, 85],
      lineWidth: 0.25,
    },
    headStyles: {
      fillColor: [255, 255, 255],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 7.0,
      minCellHeight: 5.5,
      halign: 'center',
      lineColor: [51, 65, 85],
      lineWidth: 0.25,
    },
    columnStyles: {
      0: { cellWidth: 17, halign: 'center' },
      1: { cellWidth: 9, halign: 'center' },
      2: { cellWidth: 50, halign: 'left' },
      3: { cellWidth: 13, halign: 'center', fontStyle: 'bold' },
      4: { cellWidth: 17, halign: 'center' },
      5: { cellWidth: 20, halign: 'center' },
      6: { cellWidth: 25, halign: 'center' },
      7: { cellWidth: 19, halign: 'center' },
      8: { cellWidth: 20, halign: 'center' },
    },
    didParseCell(data) {
      if (data.section === 'body' && (data.column.index === 3 || data.column.index === 6)) {
        const entry = entries[data.row.index];
        if (!entry) return;
        const kind = entry.caCompliance.statusKind;
        if (kind === 'vencido' || kind === 'sem_ca') {
          data.cell.styles.textColor = [185, 28, 28];
        } else if (kind === 'vencendo' || kind === 'sem_validade') {
          data.cell.styles.textColor = [180, 83, 9];
        } else if (data.column.index === 6) {
          data.cell.styles.textColor = [4, 120, 87];
        }
      }
    },
    margin: { left: marginX, right: marginX, bottom: 18 },
  });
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
  const nowIso = new Date().toISOString();

  const uniqueColabIds = [...new Set(list.map((m) => m.colaboradorId).filter(Boolean))];
  let singleColab = forcedColab;
  if (!singleColab && uniqueColabIds.length === 1) {
    singleColab = db.colaboradores.find((c) => c.id === uniqueColabIds[0]) ?? null;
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

  // When generating a single-collaborator receipt containing EPI/EPC items, use the exact SESMET FOR_001 form
  const caMovs = [...buckets.epi, ...buckets.epc];
  let for001EndPage = 0;
  if (singleColab && caMovs.length > 0) {
    const caEntries: ColaboradorMaterialReportEntry[] = caMovs.map((m) => {
      const prod = prodMap.get(m.produtoId);
      return {
        id: m.id,
        dateIso: m.data,
        dateDisplay: formatDateOnly(m.data),
        sku: prod ? prod.sku : '-',
        produtoNome: prod ? prod.nome : 'Material Removido',
        categoria: prod ? prod.categoria || 'Geral' : '-',
        unidade: prod ? prod.unidade : '',
        lote: prod?.lote || '-',
        quantidade: Number(m.quantidade || 0),
        sourceKind: 'Saída',
        statusLabel: 'Entregue',
        obs: m.obs || '-',
        motivo: m.motivo || (m.tipo === 'Entrada' ? 'DEVOLUÇÃO' : 'ENTREGA'),
        caCompliance: prod ? getCaComplianceStatus(prod) : getCaComplianceStatus({}),
      };
    });

    const hasEpi = buckets.epi.length > 0;
    const hasEpc = buckets.epc.length > 0;
    const sesmetTitle =
      hasEpi && hasEpc
        ? "CONTROLE DE FORNECIMENTO DE EPI's / EPC's"
        : hasEpc
          ? "CONTROLE DE FORNECIMENTO DE EPC's"
          : "CONTROLE DE FORNECIMENTO DE EPI's";
    doc.setProperties({
      title: `FICHA DE SEGURANÇA SESMT 2026 - ${sesmetTitle}`,
      subject: 'FOR_001: Controle de Fornecimento de EPI',
    });
    drawSesmetFor001Page(doc, {
      colaborador: singleColab,
      entries: caEntries,
      documentTitle: 'FICHA DE SEGURANÇA SESMT 2026',
      titleText: sesmetTitle,
      itemColumnLabel:
        hasEpi && hasEpc
          ? 'EPI / EPC FORNECIDO'
          : hasEpc
            ? 'EPC FORNECIDO'
            : 'EPI FORNECIDO',
      empresa: db.empresa,
      nowIso,
    });
    for001EndPage = doc.getNumberOfPages();

    const remainingCount = buckets.ferramental.length + buckets.outros.length;
    if (remainingCount === 0) {
      drawSesmetFor001FooterRange(doc, 1, for001EndPage, db.empresa, nowIso);
      const suffix = `_${normalizeKey(singleColab.nome)}`;
      doc.save(`FICHA_DE_SEGURANCA_SESMT_2026${suffix}_${nowIso.slice(0, 10)}.pdf`);
      return true;
    }

    doc.addPage();
  }

  drawHeader(doc, 'RELATÓRIO E COMPROVANTE DE MOVIMENTAÇÃO', db.empresa);

  doc.setTextColor(30, 41, 59);
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  const boxHeight = singleColab ? 22 : 16;
  doc.roundedRect(14, 32, pageWidth - 28, boxHeight, 2, 2, 'FD');

  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.text('Data de Emissão:', 18, 38);
  doc.setFont('helvetica', 'normal');
  doc.text(formatDate(nowIso), 46, 38);

  doc.setFont('helvetica', 'bold');
  doc.text('Registros:', 138, 38);
  doc.setFont('helvetica', 'normal');
  doc.text(
    String(for001EndPage > 0 ? buckets.ferramental.length + buckets.outros.length : list.length),
    156,
    38
  );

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

  const sectionSpecs: Array<{
    key: MovBucketKey;
    title: string;
    accent: [number, number, number];
  }> = [
    ...(for001EndPage === 0
      ? [
          {
            key: 'epi' as const,
            title: 'CATEGORIA: EPI — EQUIPAMENTOS DE PROTEÇÃO INDIVIDUAL (CA E VALIDADE)',
            accent: [127, 29, 29] as [number, number, number],
          },
          {
            key: 'epc' as const,
            title: 'CATEGORIA: EPC — EQUIPAMENTOS DE PROTEÇÃO COLETIVA (CA E VALIDADE)',
            accent: [153, 27, 27] as [number, number, number],
          },
        ]
      : []),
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
    for001EndPage === 0 && buckets.epi.length ? `EPI: ${buckets.epi.length}` : '',
    for001EndPage === 0 && buckets.epc.length ? `EPC: ${buckets.epc.length}` : '',
    buckets.ferramental.length ? `Ferramental: ${buckets.ferramental.length}` : '',
    buckets.outros.length ? `Demais categorias: ${buckets.outros.length}` : '',
  ].filter(Boolean);
  doc.text(`Categorias no relatório: ${summaryParts.join('   |   ')}`, 14, cursorY);
  cursorY += 5;

  activeSections.forEach((sec, idx) => {
    const rows = buckets[sec.key];
    if (idx > 0 && cursorY + 28 > pageHeight - 20) {
      doc.addPage();
      cursorY = 18;
    }

    const startY = cursorY;

    if (sec.key === 'epi' || sec.key === 'epc') {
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
            'SKU',
            'Material / Categoria',
            'CA',
            'Validade do CA',
            'Prev. Venc. CA',
            'Qtd',
            'Colaborador / Obs',
          ],
        ],
        body: rows.map((m, rIdx) => {
          const prod = prodMap.get(m.produtoId);
          const colab = colMap.get(m.colaboradorId);
          const forn = fornMap.get(m.fornecedorId);
          const caInfo = caInfos[rIdx];
          const extra =
            [colab ? colab.nome : '', forn ? forn.nome : '', m.obs || '']
              .filter(Boolean)
              .join(' · ') || '-';
          return [
            formatDate(m.data),
            m.tipo,
            prod ? prod.sku : '-',
            prod ? `${prod.nome}\n[${prod.categoria}]` : 'Material Removido',
            caInfo.ca || 'Não inf.',
            caInfo.validadeCa ? formatDateOnly(caInfo.validadeCa) : 'Não inf.',
            caInfo.previsaoLabel,
            `${formatQuantity(m.quantidade)} ${prod ? prod.unidade : ''}`.trim(),
            extra,
          ];
        }),
        theme: 'grid',
        styles: {
          font: 'helvetica',
          fontSize: 7.0,
          cellPadding: 1.8,
          textColor: [30, 41, 59],
          lineColor: [226, 232, 240],
        },
        headStyles: {
          fillColor: sec.accent,
          textColor: 255,
          fontStyle: 'bold',
          fontSize: 7.1,
        },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        columnStyles: {
          0: { cellWidth: 21 },
          1: { cellWidth: 12, halign: 'center' },
          2: { cellWidth: 15, fontStyle: 'bold' },
          3: { cellWidth: 'auto' },
          4: { cellWidth: 15, halign: 'center', fontStyle: 'bold' },
          5: { cellWidth: 21, halign: 'center' },
          6: { cellWidth: 24, halign: 'center', fontStyle: 'bold' },
          7: { cellWidth: 14, halign: 'right', fontStyle: 'bold' },
          8: { cellWidth: 27 },
        },
        didParseCell(data) {
          if (
            data.section === 'body' &&
            (data.column.index === 4 || data.column.index === 5 || data.column.index === 6)
          ) {
            const info = caInfos[data.row.index];
            if (!info) return;
            if (info.statusKind === 'vencido' || info.statusKind === 'sem_ca') {
              data.cell.styles.textColor = [185, 28, 28];
            } else if (info.statusKind === 'vencendo' || info.statusKind === 'sem_validade') {
              data.cell.styles.textColor = [180, 83, 9];
            } else if (data.column.index === 6) {
              data.cell.styles.textColor = [4, 120, 87];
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
            'Validade / Prev. Venc. CA',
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
          const valPrevText = caInfo.validadeCa
            ? `${formatDateOnly(caInfo.validadeCa)}\n${caInfo.previsaoLabel}`
            : caInfo.ca
              ? `Não inf.\n${caInfo.previsaoLabel}`
              : emptyCaLabel;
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
            valPrevText,
            `${formatQuantity(m.quantidade)} ${prod ? prod.unidade : ''}`.trim(),
            obsTexto,
          ];
        }),
        theme: 'grid',
        styles: {
          font: 'helvetica',
          fontSize: 7.0,
          cellPadding: 1.8,
          textColor: [30, 41, 59],
          lineColor: [226, 232, 240],
        },
        headStyles: {
          fillColor: sec.accent,
          textColor: 255,
          fontStyle: 'bold',
          fontSize: 7.1,
        },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        columnStyles: {
          0: { cellWidth: 21 },
          1: { cellWidth: 12, halign: 'center' },
          2: { cellWidth: 19, fontStyle: 'bold' },
          3: { cellWidth: 15 },
          4: { cellWidth: 'auto' },
          5: { cellWidth: 15, halign: 'center', fontStyle: 'bold' },
          6: { cellWidth: 28, halign: 'center' },
          7: { cellWidth: 14, halign: 'right', fontStyle: 'bold' },
          8: { cellWidth: 26 },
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
            } else if (info.validadeCa && data.column.index === 6) {
              data.cell.styles.textColor = [4, 120, 87];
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

  drawPageFooters(doc, nowIso, for001EndPage + 1);
  if (for001EndPage > 0) {
    drawSesmetFor001FooterRange(doc, 1, for001EndPage, db.empresa, nowIso);
  }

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
            'CA / Validade e Previsão',
            `${prodCa.ca ? `CA ${prodCa.ca}` : 'Não informado'} — Val.: ${
              prodCa.validadeCa
                ? `${formatDateOnly(prodCa.validadeCa)} (${prodCa.previsaoLabel})`
                : 'Não informada'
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

  if (isCaGroup) {
    const sesmetTitle =
      group === 'epc'
        ? "CONTROLE DE FORNECIMENTO DE EPC's"
        : "CONTROLE DE FORNECIMENTO DE EPI's";
    doc.setProperties({
      title: `FICHA DE SEGURANÇA SESMT 2026 - ${sesmetTitle}`,
      subject: 'FOR_001: Controle de Fornecimento de EPI',
    });
    sections.forEach((sec, idx) => {
      drawSesmetFor001Page(doc, {
        colaborador: sec.colaborador,
        entries: sec.entries,
        documentTitle: 'FICHA DE SEGURANÇA SESMT 2026',
        titleText: sesmetTitle,
        itemColumnLabel: group === 'epc' ? 'EPC FORNECIDO' : 'EPI FORNECIDO',
        empresa: db.empresa,
        nowIso,
        startOnNewPage: idx > 0,
      });
    });

    drawSesmetFor001FooterRange(doc, 1, doc.getNumberOfPages(), db.empresa, nowIso);
    const singleMode =
      sections.length === 1 && opts?.colaboradorIds?.length === 1;
    const fileName = singleMode
      ? `FICHA_DE_SEGURANCA_SESMT_2026_${labelGroup}_${normalizeKey(sections[0].colaborador.nome)}_${nowIso.slice(0, 10)}.pdf`
      : `FICHA_DE_SEGURANCA_SESMT_2026_${labelGroup}_Por_Colaborador_${nowIso.slice(0, 10)}.pdf`;
    doc.save(fileName);
    return true;
  }

  drawHeader(
    doc,
    'RELATÓRIO DE FERRAMENTAL POR COLABORADOR',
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
            'Prev. Venc. CA',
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
          entry.caCompliance.previsaoLabel,
          `${formatQuantity(entry.quantidade)} ${entry.unidade}`,
          entry.sourceKind === 'Empréstimo'
            ? `${entry.statusLabel}${entry.obs && entry.obs !== '-' ? ` · ${entry.obs}` : ''}`
            : entry.obs,
        ]),
        theme: 'grid',
        styles: {
          font: 'helvetica',
          fontSize: 7.3,
          cellPadding: 2.1,
          textColor: [30, 41, 59],
          lineColor: [226, 232, 240],
        },
        headStyles: {
          fillColor: [30, 64, 175],
          textColor: 255,
          fontStyle: 'bold',
          fontSize: 7.4,
        },
        alternateRowStyles: { fillColor: [248, 250, 252] },
        columnStyles: {
          0: { cellWidth: 18, halign: 'center' },
          1: { cellWidth: 16, fontStyle: 'bold' },
          2: { cellWidth: 'auto' },
          3: { cellWidth: 16, halign: 'center', fontStyle: 'bold' },
          4: { cellWidth: 23, halign: 'center' },
          5: { cellWidth: 26, halign: 'center', fontStyle: 'bold' },
          6: { cellWidth: 15, halign: 'right' },
          7: { cellWidth: 25 },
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
                    ? ` (Val. ${formatDateOnly(entry.caCompliance.validadeCa)} · ${entry.caCompliance.previsaoLabel})`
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

