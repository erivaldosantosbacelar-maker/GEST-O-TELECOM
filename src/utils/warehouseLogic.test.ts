import test from 'node:test';
import assert from 'node:assert/strict';
import * as XLSX from 'xlsx';
import { createDefaultDB } from './seed';
import {
  parseSpreadsheetBufferExact,
  parseWorkbookBufferExact,
} from './spreadsheetReader';
import {
  buildCameraConstraintCandidates,
  inferCameraFacing,
  pickCameraForFacing,
} from './cameraUtils';
import {
  buildSupplierSearchUrls,
  extractProductNameFromHtml,
  inferWarehouseCategory,
  isSafePublicHttpUrl,
  normalizeSupplierSiteUrl,
} from './supplierLookupParser';
import {
  applyBatchMovimentacao,
  applyInventarioAdjustments,
  buildColaboradorLoadBreakdown,
  buildColaboradoresCSV,
  buildMaterialReportByColaborador,
  buildMovimentacoesCSV,
  buildProdutosCSV,
  classifyMaterialReportGroup,
  computeCategoryBreakdown,
  computeDashboardKPIs,
  computeEAN13CheckDigit,
  computePurchaseSuggestions,
  createEmprestimo,
  detectImportColumnMap,
  devolverEmprestimo,
  filterColaboradores,
  filterFornecedores,
  filterMovimentacoes,
  filterProdutos,
  filterProdutosByReportGroup,
  formatDateOnly,
  generateEAN13,
  generateNextMatricula,
  generateNextSKU,
  getCaComplianceStatus,
  getExpiryStatus,
  isValidEAN13,
  mapImportedRows,
  mergeImportedRows,
  normalizeOriginalJsonDatabase,
  parseFlexibleDateTimeToISO,
  parseNumberBR,
  resolveScannedCode,
  rollbackMovimentacao,
  suggestImportTargetForSheet,
  toDateTimeLocalInput,
  updateMovimentacao,
} from './warehouseLogic';

test('parseNumberBR handles Brazilian currency, commas, dots, and fallbacks', () => {
  assert.equal(parseNumberBR(42), 42);
  assert.equal(parseNumberBR('R$ 1.250,90'), 1250.9);
  assert.equal(parseNumberBR('14,90'), 14.9);
  assert.equal(parseNumberBR('189.00'), 189);
  assert.equal(parseNumberBR('', 5), 5);
  assert.equal(parseNumberBR('invalido', 10), 10);
});

test('formatDateOnly formats ISO YYYY-MM-DD without timezone drift', () => {
  assert.equal(formatDateOnly('2025-03-15'), '15/03/2025');
  assert.equal(formatDateOnly('2026-01-01T00:00:00.000Z'), '01/01/2026');
  assert.equal(formatDateOnly(''), '-');
});

test('SKU, EAN-13, and matricula generators produce valid unique codes', () => {
  const db = createDefaultDB(Date.UTC(2026, 5, 10, 12, 0, 0));

  assert.equal(generateNextSKU('EPIs', db.produtos), 'EPI-019');
  assert.equal(generateNextSKU('Soldagem', db.produtos), 'SOL-001');

  const ean = generateEAN13(db.produtos);
  assert.equal(ean.length, 13);
  assert.equal(isValidEAN13(ean), true);
  assert.equal(computeEAN13CheckDigit('789100000101'), '1');
  assert.ok(db.produtos.every((p) => isValidEAN13(p.codigoBarras ?? '')));

  const mat = generateNextMatricula(db.colaboradores);
  assert.equal(mat, '1106');
});

test('resolveScannedCode matches R2T and legacy ESB QR payloads, control chars, leading-zero EAN, URLs, and CNPJ', () => {
  const db = createDefaultDB(Date.UTC(2026, 5, 10, 12, 0, 0));

  const byQrProd = resolveScannedCode(db, 'R2T:PROD:EPI-001\r\n');
  assert.equal(byQrProd.kind, 'produto');
  if (byQrProd.kind === 'produto') assert.equal(byQrProd.item.id, 'P001');

  const byLegacyQrProd = resolveScannedCode(db, 'ESB:PROD:EPI-001');
  assert.equal(byLegacyQrProd.kind, 'produto');
  if (byLegacyQrProd.kind === 'produto') assert.equal(byLegacyQrProd.item.id, 'P001');

  const byEan = resolveScannedCode(db, '7891000001028');
  assert.equal(byEan.kind, 'produto');
  if (byEan.kind === 'produto') assert.equal(byEan.item.sku, 'FER-012');

  const byLeadingZeroEan = resolveScannedCode(db, '07891000001028');
  assert.equal(byLeadingZeroEan.kind, 'produto');
  if (byLeadingZeroEan.kind === 'produto') assert.equal(byLeadingZeroEan.item.sku, 'FER-012');

  const byUrlCode = resolveScannedCode(db, 'https://almox.example.com/item?sku=EPI-001');
  assert.equal(byUrlCode.kind, 'produto');
  if (byUrlCode.kind === 'produto') assert.equal(byUrlCode.item.id, 'P001');

  const byQrColab = resolveScannedCode(db, 'R2T:COLAB:1089');
  assert.equal(byQrColab.kind, 'colaborador');
  if (byQrColab.kind === 'colaborador') assert.equal(byQrColab.item.id, 'C002');

  const byMat = resolveScannedCode(db, '1042');
  assert.equal(byMat.kind, 'colaborador');

  const byCnpj = resolveScannedCode(db, '12345678000190');
  assert.equal(byCnpj.kind, 'fornecedor');

  const missing = resolveScannedCode(db, 'R2T:PROD:NOVO-999');
  assert.equal(missing.kind, 'not_found');
  if (missing.kind === 'not_found') assert.equal(missing.normalizedCode, 'NOVO-999');
});

test('filterProdutos supports accent-insensitive search, barcode, category, critical, and expiry', () => {
  const now = Date.UTC(2026, 5, 10, 12, 0, 0);
  const db = createDefaultDB(now);

  const byAccent = filterProdutos(db.produtos, { query: 'protecao nitrilica', categoria: '', estoque: '' }, now);
  assert.equal(byAccent.length, 1);
  assert.equal(byAccent[0].sku, 'EPI-001');

  const byBarcode = filterProdutos(db.produtos, { query: '7891000001035', categoria: '', estoque: '' }, now);
  assert.equal(byBarcode.length, 1);
  assert.equal(byBarcode[0].sku, 'EL-044');

  const criticos = filterProdutos(db.produtos, { query: '', categoria: '', estoque: 'critico' }, now);
  assert.deepEqual(
    criticos.map((p) => p.sku),
    ['FER-012', 'EPI-018']
  );

  const vencendo = filterProdutos(db.produtos, { query: '', categoria: '', estoque: 'vencendo' }, now);
  assert.equal(vencendo.length, 1);
  assert.equal(vencendo[0].sku, 'FER-012');
  assert.equal(getExpiryStatus('2026-06-01', now), 'vencido');
});

test('filterColaboradores and filterFornecedores combine text and dropdown criteria', () => {
  const db = createDefaultDB(Date.UTC(2026, 5, 10, 12, 0, 0));

  const col = filterColaboradores(db.colaboradores, {
    query: 'mariana',
    setor: 'Produção',
    status: 'Ativo',
  });
  assert.equal(col.length, 1);
  assert.equal(col[0].matricula, '1089');

  const forn = filterFornecedores(db.fornecedores, {
    query: 'seguranca',
    categoria: 'EPIs',
  });
  assert.equal(forn.length, 1);
  assert.equal(forn[0].id, 'F001');
});

test('applyBatchMovimentacao updates stock atomically and supports custom timestamp', () => {
  const db = createDefaultDB(Date.UTC(2026, 5, 10, 12, 0, 0));

  const failed = applyBatchMovimentacao(db, {
    tipo: 'Saída',
    colaboradorId: 'C001',
    fornecedorId: '',
    obs: 'Teste bloqueio',
    items: [
      { produtoId: 'P001', quantidade: 5 },
      { produtoId: 'P002', quantidade: 20 },
    ],
  });
  assert.equal(failed.ok, false);
  assert.equal(db.produtos.find((p) => p.id === 'P001')?.estoque, 45);

  const ok = applyBatchMovimentacao(db, {
    tipo: 'Saída',
    colaboradorId: 'C001',
    fornecedorId: '',
    obs: 'OS #990',
    items: [
      { produtoId: 'P001', quantidade: 3 },
      { produtoId: 'P001', quantidade: 2 },
      { produtoId: 'P002', quantidade: 4 },
    ],
    timestamp: '2025-11-20T14:30:00.000Z',
  });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.created.length, 2);
    assert.equal(ok.created[0].data, '2025-11-20T14:30:00.000Z');
    assert.equal(ok.db.produtos.find((p) => p.id === 'P001')?.estoque, 40);
    assert.equal(ok.db.produtos.find((p) => p.id === 'P002')?.estoque, 8);
  }
});

test('updateMovimentacao edits date and recalculates stock delta safely', () => {
  const db = createDefaultDB(Date.UTC(2026, 5, 10, 12, 0, 0));

  // M002 is Saída of 5 units of P001 (stock is 45). Changing to Saída of 10 -> stock should become 40.
  const res = updateMovimentacao(db, 'M002', {
    data: '2025-05-01T09:15:00.000Z',
    tipo: 'Saída',
    quantidade: 10,
    colaboradorId: 'C002',
    fornecedorId: '',
    obs: 'Data corrigida',
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.db.produtos.find((p) => p.id === 'P001')?.estoque, 40);
    const updated = res.db.movimentacoes.find((m) => m.id === 'M002');
    assert.equal(updated?.data, '2025-05-01T09:15:00.000Z');
    assert.equal(updated?.obs, 'Data corrigida');
  }

  // Reject quantity that would make stock negative (reverted stock is 50, so 60 fails)
  const bad = updateMovimentacao(db, 'M002', {
    data: '2025-05-01T09:15:00.000Z',
    tipo: 'Saída',
    quantidade: 60,
    colaboradorId: 'C001',
    fornecedorId: '',
    obs: '',
  });
  assert.equal(bad.ok, false);
});

test('rollbackMovimentacao restores balance on Saída delete and deducts on Entrada delete', () => {
  const db = createDefaultDB(Date.UTC(2026, 5, 10, 12, 0, 0));

  const afterRollbackSaida = rollbackMovimentacao(db, 'M002');
  assert.equal(afterRollbackSaida.produtos.find((p) => p.id === 'P001')?.estoque, 50);

  const afterRollbackEntrada = rollbackMovimentacao(db, 'M001');
  assert.equal(afterRollbackEntrada.produtos.find((p) => p.id === 'P001')?.estoque, 0);
});

test('createEmprestimo and devolverEmprestimo adjust stock properly', () => {
  const db = createDefaultDB(Date.UTC(2026, 5, 10, 12, 0, 0));
  const created = createEmprestimo(db, {
    produtoId: 'P006',
    colaboradorId: 'C002',
    quantidade: 2,
    dataRetirada: '2026-06-10',
    dataPrevisao: '2026-06-15',
    baixarEstoque: true,
    obs: 'Manutenção preventiva',
  });
  assert.equal(created.ok, true);
  if (created.ok) {
    assert.equal(created.db.produtos.find((p) => p.id === 'P006')?.estoque, 2);
    const returned = devolverEmprestimo(created.db, created.created.id, '2026-06-12', 'OK');
    assert.equal(returned.produtos.find((p) => p.id === 'P006')?.estoque, 4);
    assert.equal(returned.emprestimos.find((e) => e.id === created.created.id)?.status, 'Devolvido');
  }
});

test('applyInventarioAdjustments records divergences and creates adjustment movements', () => {
  const db = createDefaultDB(Date.UTC(2026, 5, 10, 12, 0, 0));
  const res = applyInventarioAdjustments(
    db,
    [
      { produtoId: 'P001', contado: 42 }, // -3 (Saída)
      { produtoId: 'P002', contado: 15 }, // +3 (Entrada)
      { produtoId: 'P003', contado: 6 },  // no diff
    ],
    'C003',
    'Contagem mensal'
  );
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.adjustedCount, 2);
    assert.equal(res.db.produtos.find((p) => p.id === 'P001')?.estoque, 42);
    assert.equal(res.db.produtos.find((p) => p.id === 'P002')?.estoque, 15);
    assert.equal(res.db.movimentacoes.length, db.movimentacoes.length + 2);
    assert.equal(res.db.inventarios.length, 1);
  }
});

test('filterMovimentacoes, import merge, analytics, and CSV builders work properly', () => {
  const now = Date.UTC(2026, 5, 10, 12, 0, 0);
  const db = createDefaultDB(now);

  const movRes = filterMovimentacoes(db, {
    query: '',
    tipo: 'Entrada',
    materialNome: 'luva',
    colaboradorNome: 'roberto',
    fornecedorNome: 'seguranca',
    dataInicio: '',
    dataFim: '',
  });
  assert.equal(movRes.length, 1);

  const rawRows = [
    {
      Código: 'EPI-001',
      Descrição: 'Luva Nitrílica Atualizada',
      Categoria: 'EPIs',
      UND: 'par',
      Saldo: '60',
      'Estoque Mínimo': '25',
      'Preço Unitário': 'R$ 16,50',
      Prateleira: 'A1-P01',
      'Data Cadastro': '15/02/2025',
    },
  ];
  const mapped = mapImportedRows(rawRows, 'produtos');
  const merged = mergeImportedRows(db, 'produtos', mapped, true);
  assert.equal(merged.atualizados, 1);
  assert.equal(merged.db.produtos.find((p) => p.sku === 'EPI-001')?.dataCadastro, '2025-02-15');

  const kpis = computeDashboardKPIs(db, now);
  assert.equal(kpis.totalProdutos, 6);
  assert.equal(kpis.emprestimosAtrasados.length, 1);

  const breakdown = computeCategoryBreakdown(db.produtos);
  assert.ok(breakdown.length >= 4);

  const suggestions = computePurchaseSuggestions(db.produtos);
  assert.equal(suggestions.length, 2);

  const prodCsv = buildProdutosCSV(db.produtos);
  assert.ok(prodCsv.startsWith('\uFEFFSKU;Código de Barras;Nome;'));
  const movCsv = buildMovimentacoesCSV(db.movimentacoes, db);
  assert.ok(movCsv.startsWith('\uFEFFData;Tipo;SKU;'));
  const colabCsv = buildColaboradoresCSV(db.colaboradores);
  assert.ok(colabCsv.startsWith('\uFEFFMatrícula;Nome Completo;Setor;'));
  assert.ok(colabCsv.includes('Carlos Eduardo Silva'));
});

test('cameraUtils picks main rear vs front camera and embeds facingMode/deviceId inside videoConstraints', () => {
  const cams = [
    { id: 'cam-front', label: 'camera2 1, facing front' },
    { id: 'cam-wide', label: 'camera2 2, facing back ultra-wide' },
    { id: 'cam-back', label: 'camera2 0, facing back' },
  ];

  assert.equal(pickCameraForFacing(cams, 'environment'), 'cam-back');
  assert.equal(pickCameraForFacing(cams, 'user'), 'cam-front');
  assert.equal(inferCameraFacing('Front Selfie Webcam'), 'user');
  assert.equal(inferCameraFacing('Camera Traseira Principal'), 'environment');

  const rearCandidates = buildCameraConstraintCandidates('environment', 'cam-back', cams);
  assert.deepEqual(rearCandidates[0].deviceId, { exact: 'cam-back' });
  assert.deepEqual(rearCandidates[1].facingMode, { exact: 'environment' });

  const frontCandidates = buildCameraConstraintCandidates('user', 'cam-front', cams);
  assert.deepEqual(frontCandidates[0].deviceId, { exact: 'cam-front' });
  assert.deepEqual(frontCandidates[1].facingMode, { exact: 'user' });
});

test('supplierLookupParser validates public supplier URLs, builds search URLs, and extracts product names', () => {
  assert.equal(isSafePublicHttpUrl('https://www.vonder.com.br/produto/123'), true);
  assert.equal(isSafePublicHttpUrl('http://localhost:3000/api'), false);
  assert.equal(isSafePublicHttpUrl('http://192.168.1.10/admin'), false);
  assert.equal(isSafePublicHttpUrl('http://127.0.0.1:8080'), false);
  assert.equal(isSafePublicHttpUrl('file:///etc/passwd'), false);

  assert.equal(normalizeSupplierSiteUrl('lojadomecanico.com.br'), 'https://lojadomecanico.com.br');
  assert.equal(normalizeSupplierSiteUrl('localhost:3000'), null);

  const customUrls = buildSupplierSearchUrls('https://exemplo.com.br/busca?cod={codigo}', '7891234567895');
  assert.deepEqual(customUrls, ['https://exemplo.com.br/busca?cod=7891234567895']);

  const defaultUrls = buildSupplierSearchUrls('fornecedor.com.br', 'FER-999');
  assert.ok(defaultUrls.includes('https://fornecedor.com.br/busca?q=FER-999'));

  const jsonLdHtml = `
    <html>
      <head>
        <title>Busca por 7891234567895 - Loja Exemplo</title>
        <script type="application/ld+json">
          {"@type": "Product", "name": "Esmerilhadeira Angular 4.1/2 850W &amp; Acessórios", "brand": {"name": "Vonder"}}
        </script>
      </head>
    </html>`;
  const parsedJsonLd = extractProductNameFromHtml(jsonLdHtml, 'https://fornecedor.com.br/p/1', '7891234567895');
  assert.equal(parsedJsonLd?.nome, 'Esmerilhadeira Angular 4.1/2 850W & Acessórios');
  assert.equal(parsedJsonLd?.marca, 'Vonder');

  const blockedHtml = `<html><head><title>Radware Bot Manager Captcha</title></head></html>`;
  assert.equal(extractProductNameFromHtml(blockedHtml, 'https://fornecedor.com.br', '7891234567895'), null);

  const cats = ['EPIs', 'Ferramentas', 'Elétrica', 'Escritório'];
  assert.equal(inferWarehouseCategory('Luva Nitrílica Preta', cats), 'EPIs');
  assert.equal(inferWarehouseCategory('Esmerilhadeira Angular 850W', cats), 'Ferramentas');
  assert.equal(inferWarehouseCategory('Cabo Flexível 4mm', cats), 'Elétrica');
});

test('parseSpreadsheetBufferExact preserves leading zeros, alphanumeric matriculas, SQL headers, and exact dates in CSV and XLSX', () => {
  const csvText =
    '\uFEFFID_COLABORADOR;NR_MATRICULA;NM_COLABORADOR;DS_SETOR;DS_CARGO;DT_ADMISSAO;ST_COLABORADOR\n' +
    'COL-900;001042;Antônio Marcos Lima;Logística;Conferente;15/02/2024;Ativo\n' +
    'COL-901;0007-B;Fernanda Souza;Manutenção;Técnica;03/11/2023;Desligado\n';
  const csvBytes = new TextEncoder().encode(csvText);
  const csvRows = parseSpreadsheetBufferExact(
    csvBytes.buffer.slice(csvBytes.byteOffset, csvBytes.byteOffset + csvBytes.byteLength),
    'colaboradores_erp.csv'
  );
  assert.equal(csvRows.length, 2);
  assert.equal(csvRows[0].NR_MATRICULA, '001042');
  assert.equal(csvRows[1].NR_MATRICULA, '0007-B');

  const colMap = detectImportColumnMap(Object.keys(csvRows[0]), 'colaboradores');
  assert.equal(colMap.id, 'ID_COLABORADOR');
  assert.equal(colMap.matricula, 'NR_MATRICULA');
  assert.equal(colMap.nome, 'NM_COLABORADOR');
  assert.equal(colMap.setor, 'DS_SETOR');
  assert.equal(colMap.cargo, 'DS_CARGO');
  assert.equal(colMap.dataCadastro, 'DT_ADMISSAO');
  assert.equal(colMap.status, 'ST_COLABORADOR');

  const mapped = mapImportedRows(csvRows, 'colaboradores', colMap);
  assert.equal(mapped.length, 2);
  assert.deepEqual(mapped[0], {
    id: 'COL-900',
    matricula: '001042',
    nome: 'Antônio Marcos Lima',
    setor: 'Logística',
    cargo: 'Conferente',
    contato: '',
    status: 'Ativo',
    dataCadastro: '2024-02-15',
  });
  assert.deepEqual(mapped[1], {
    id: 'COL-901',
    matricula: '0007-B',
    nome: 'Fernanda Souza',
    setor: 'Manutenção',
    cargo: 'Técnica',
    contato: '',
    status: 'Inativo',
    dataCadastro: '2023-11-03',
  });

  // XLSX workbook with numeric zero-padded matricula cell & Excel serial date cell
  const ws: XLSX.WorkSheet = {
    A1: { t: 's', v: 'Matricula' },
    B1: { t: 's', v: 'Nome' },
    C1: { t: 's', v: 'DataCadastro' },
    A2: { t: 'n', v: 42, z: '00000' },
    B2: { t: 's', v: 'Lucas Oliveira' },
    C2: { t: 'n', v: 45337, z: 'dd/mm/yyyy' }, // 2024-02-15 in Excel 1900 epoch
    '!ref': 'A1:C2',
  };
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Colaboradores');
  const xlsxOut = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;

  const xlsxRows = parseSpreadsheetBufferExact(xlsxOut, 'banco_interno.xlsx');
  assert.equal(xlsxRows.length, 1);
  assert.equal(xlsxRows[0].Matricula, '00042');
  assert.equal(xlsxRows[0].DataCadastro, '2024-02-15');
});

test('exported CSVs round-trip cleanly through exact import without fabricating missing keys or dates', () => {
  const db = createDefaultDB(Date.UTC(2026, 5, 10, 12, 0, 0));
  const prodCsv = buildProdutosCSV(db.produtos);
  const prodBytes = new TextEncoder().encode(prodCsv);
  const parsedProd = parseSpreadsheetBufferExact(
    prodBytes.buffer.slice(prodBytes.byteOffset, prodBytes.byteOffset + prodBytes.byteLength),
    'materiais.csv'
  );
  const mappedProd = mapImportedRows(parsedProd, 'produtos');
  assert.equal(mappedProd.length, db.produtos.length);
  assert.equal((mappedProd[0] as { codigoBarras: string }).codigoBarras, db.produtos[0].codigoBarras);
  assert.equal((mappedProd[0] as { dataCadastro?: string }).dataCadastro, db.produtos[0].dataCadastro);

  // Never fabricates "1000" when Matricula is blank in file
  const blankMatRows = mapImportedRows([{ Nome: 'Visitante Externo', Setor: 'ADM' }], 'colaboradores');
  assert.equal(blankMatRows.length, 1);
  assert.equal((blankMatRows[0] as { matricula: string }).matricula, '');

  // Merge preserves imported original id & matricula
  const merged = mergeImportedRows(
    db,
    'colaboradores',
    [
      {
        id: 'DB-777',
        matricula: '000999',
        nome: 'Patrícia Campos',
        setor: 'RH',
        cargo: 'Analista',
        contato: '(75) 99999-0000',
        status: 'Ativo',
        dataCadastro: '2022-08-19',
      },
    ],
    true
  );
  assert.equal(merged.inseridos, 1);
  const inserted = merged.db.colaboradores.find((c) => c.id === 'DB-777');
  assert.equal(inserted?.matricula, '000999');
  assert.equal(inserted?.dataCadastro, '2022-08-19');
});

test('EPI, EPC, and Ferramental classification and CA / Validade do CA compliance work accurately', () => {
  const now = Date.UTC(2026, 5, 10, 12, 0, 0);
  const db = createDefaultDB(now);

  assert.equal(filterProdutosByReportGroup(db.produtos, 'epi').length, 2);
  assert.equal(filterProdutosByReportGroup(db.produtos, 'ferramental').length, 2);
  assert.equal(filterProdutosByReportGroup(db.produtos, 'epc').length, 0);

  assert.equal(
    classifyMaterialReportGroup({ categoria: 'EPCs', sku: 'EPC-001', nome: 'Trava-Quedas Retrátil' }),
    'epc'
  );
  assert.equal(
    classifyMaterialReportGroup({ categoria: 'Proteção Coletiva', sku: 'MAT-099', nome: 'Cone Refletivo' }),
    'epc'
  );
  assert.equal(
    classifyMaterialReportGroup({ categoria: 'Ferramentas', sku: 'FER-031', nome: 'Furadeira' }),
    'ferramental'
  );

  // Explicit CA + Validade CA
  const okCa = getCaComplianceStatus(db.produtos[0], now);
  assert.equal(okCa.ca, '35842');
  assert.equal(okCa.statusKind, 'ok');

  // Legacy numeric CA inside lote + validade
  const legacyCa = getCaComplianceStatus({ lote: '41234', validade: '2026-06-25' }, now);
  assert.equal(legacyCa.ca, '41234');
  assert.equal(legacyCa.validadeCa, '2026-06-25');
  assert.equal(legacyCa.statusKind, 'vencendo');
  assert.equal(legacyCa.diasRestantes, 15);
  assert.equal(legacyCa.previsaoLabel, 'Vence em 15 dias');

  const todayCa = getCaComplianceStatus({ ca: '12345', validadeCa: '2026-06-10' }, now);
  assert.equal(todayCa.diasRestantes, 0);
  assert.equal(todayCa.previsaoLabel, 'Vence hoje');

  const oneDayCa = getCaComplianceStatus({ ca: '12346', validadeCa: '2026-06-11' }, now);
  assert.equal(oneDayCa.diasRestantes, 1);
  assert.equal(oneDayCa.previsaoLabel, 'Vence em 1 dia');

  const expiredOneDayCa = getCaComplianceStatus({ ca: '99880', validadeCa: '2026-06-09' }, now);
  assert.equal(expiredOneDayCa.statusKind, 'vencido');
  assert.equal(expiredOneDayCa.diasRestantes, -1);
  assert.equal(expiredOneDayCa.previsaoLabel, 'Vencido há 1 dia');

  const expiredCa = getCaComplianceStatus({ ca: '99881', validadeCa: '2026-05-01' }, now);
  assert.equal(expiredCa.statusKind, 'vencido');
  assert.equal(expiredCa.diasRestantes, -40);
  assert.equal(expiredCa.previsaoLabel, 'Vencido há 40 dias');

  const missingCa = getCaComplianceStatus({ lote: 'LT-2026', validadeCa: '' }, now);
  assert.equal(missingCa.statusKind, 'sem_ca');
  assert.equal(missingCa.diasRestantes, null);
  assert.equal(missingCa.previsaoLabel, 'Sem previsão');

  const missingValidadeCa = getCaComplianceStatus({ ca: '55112', validadeCa: '' }, now);
  assert.equal(missingValidadeCa.statusKind, 'sem_validade');
  assert.equal(missingValidadeCa.diasRestantes, null);
  assert.equal(missingValidadeCa.previsaoLabel, 'Sem previsão');
});

test('buildMaterialReportByColaborador groups EPI, EPC (with CA/Validade), and Ferramental strictly per collaborator', () => {
  const now = Date.UTC(2026, 5, 10, 12, 0, 0);
  const db = createDefaultDB(now);

  // EPI: excludes M001 (Entrada by C003), includes M002 (Saída to C001) and EMP002 (Loan to C002)
  const epiSections = buildMaterialReportByColaborador(db, 'epi', { nowMs: now });
  assert.equal(epiSections.length, 2);
  assert.equal(epiSections[0].colaborador.id, 'C001');
  assert.equal(epiSections[0].entries[0].sku, 'EPI-001');
  assert.equal(epiSections[0].entries[0].caCompliance.ca, '35842');
  assert.ok(epiSections[0].entries[0].caCompliance.validadeCa);
  assert.equal(epiSections[1].colaborador.id, 'C002');
  assert.equal(epiSections[1].entries[0].sku, 'EPI-018');
  assert.equal(epiSections[1].entries[0].caCompliance.ca, '31469');

  // Single-collaborator filter
  const onlyC001 = buildMaterialReportByColaborador(db, 'epi', {
    colaboradorIds: ['C001'],
    nowMs: now,
  });
  assert.equal(onlyC001.length, 1);
  assert.equal(onlyC001[0].colaborador.matricula, '1042');

  // Ferramental: C001 (EMP001 Furadeira) & C002 (M003 Disco de Corte)
  const ferrSections = buildMaterialReportByColaborador(db, 'ferramental', { nowMs: now });
  assert.equal(ferrSections.length, 2);
  assert.equal(ferrSections[0].colaborador.id, 'C001');
  assert.equal(ferrSections[0].entries[0].sku, 'FER-031');
  assert.ok(ferrSections[0].entries[0].statusLabel.startsWith('Atrasado'));
  assert.equal(ferrSections[1].colaborador.id, 'C002');
  assert.equal(ferrSections[1].entries[0].sku, 'FER-012');

  // EPC: add EPC item with CA and Validade do CA and issue Saída to C001
  const dbWithEpc = {
    ...db,
    produtos: [
      ...db.produtos,
      {
        id: 'P007',
        sku: 'EPC-001',
        codigoBarras: '7891000001073',
        nome: 'Trava-Quedas Retrátil 6m',
        categoria: 'EPCs',
        unidade: 'UN',
        estoque: 5,
        minimo: 1,
        preco: 650,
        local: 'E1-P01',
        lote: 'TQ-01',
        validade: '',
        ca: '44910',
        validadeCa: '2028-12-31',
        dataCadastro: '2026-01-10',
      },
    ],
  };
  const movRes = applyBatchMovimentacao(dbWithEpc, {
    tipo: 'Saída',
    colaboradorId: 'C001',
    fornecedorId: '',
    obs: 'Trabalho em altura torre B',
    items: [{ produtoId: 'P007', quantidade: 1 }],
  });
  assert.equal(movRes.ok, true);
  if (movRes.ok) {
    const epcSections = buildMaterialReportByColaborador(movRes.db, 'epc', { nowMs: now });
    assert.equal(epcSections.length, 1);
    assert.equal(epcSections[0].colaborador.id, 'C001');
    assert.equal(epcSections[0].entries[0].caCompliance.ca, '44910');
    assert.equal(epcSections[0].entries[0].caCompliance.validadeCa, '2028-12-31');
  }
});

test('buildColaboradorLoadBreakdown distinguishes EPI, EPC, Ferramental, and Demais Categorias for launch vs full load', () => {
  const now = Date.UTC(2026, 5, 10, 12, 0, 0);
  const db = createDefaultDB(now);

  // Batch launch onto C001 mixing EPI (P001), Ferramental (P002), and Elétrica (P003)
  const batch = applyBatchMovimentacao(db, {
    tipo: 'Saída',
    colaboradorId: 'C001',
    fornecedorId: '',
    obs: 'Kit obra',
    items: [
      { produtoId: 'P001', quantidade: 1 },
      { produtoId: 'P002', quantidade: 2 },
      { produtoId: 'P003', quantidade: 1 },
    ],
  });
  assert.equal(batch.ok, true);
  if (batch.ok) {
    const launchOnly = buildColaboradorLoadBreakdown(batch.db, 'C001', {
      movimentacaoIds: batch.created.map((m) => m.id),
      nowMs: now,
    });
    assert.equal(launchOnly.epi.length, 1);
    assert.equal(launchOnly.epi[0].categoria, 'EPIs');
    assert.equal(launchOnly.epi[0].caCompliance.ca, '35842');
    assert.equal(launchOnly.ferramental.length, 1);
    assert.equal(launchOnly.ferramental[0].categoria, 'Ferramentas');
    assert.equal(launchOnly.outros.length, 1);
    assert.equal(launchOnly.outros[0].categoria, 'Elétrica');
    assert.equal(launchOnly.epc.length, 0);
    assert.equal(launchOnly.totalRegistros, 3);

    // Full load includes historical M002 (EPI) + EMP001 (Ferramental) + newly launched 3 items
    const fullLoad = buildColaboradorLoadBreakdown(batch.db, 'C001', { nowMs: now });
    assert.equal(fullLoad.epi.length, 2);
    assert.equal(fullLoad.ferramental.length, 2);
    assert.equal(fullLoad.outros.length, 1);
    assert.equal(fullLoad.totalRegistros, 5);

    // Report filtered by launch movimentacaoIds returns only newly launched EPI
    const scopedEpi = buildMaterialReportByColaborador(batch.db, 'epi', {
      colaboradorIds: ['C001'],
      movimentacaoIds: batch.created.map((m) => m.id),
      nowMs: now,
    });
    assert.equal(scopedEpi.length, 1);
    assert.equal(scopedEpi[0].entries.length, 1);
    assert.equal(scopedEpi[0].entries[0].categoria, 'EPIs');
  }
});

test('applyBatchMovimentacao persists inline CA, Validade CA, and categoria edits and buildMovimentacoesCSV exports CA fields', () => {
  const now = Date.UTC(2026, 5, 10, 12, 0, 0);
  const baseDb = createDefaultDB(now);
  const dbWithBoot = {
    ...baseDb,
    produtos: [
      ...baseDb.produtos,
      {
        id: 'P099',
        sku: 'BOT038',
        codigoBarras: '7891000009991',
        nome: 'BOTA DE COURO C/ ELASTICO 38',
        categoria: 'Geral',
        unidade: 'PR',
        estoque: 4,
        minimo: 1,
        preco: 120,
        local: 'B1-P02',
        lote: '',
        validade: '',
        ca: '',
        validadeCa: '',
        dataCadastro: '2026-01-10',
      },
    ],
  };

  const res = applyBatchMovimentacao(dbWithBoot, {
    tipo: 'Saída',
    colaboradorId: 'C001',
    fornecedorId: '',
    obs: 'Entrega bota com CA',
    items: [
      {
        produtoId: 'P099',
        quantidade: 1,
        categoria: 'EPIs',
        ca: '40512',
        validadeCa: '2028-09-15',
      },
    ],
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    const updatedBoot = res.db.produtos.find((p) => p.id === 'P099');
    assert.equal(updatedBoot?.estoque, 3);
    assert.equal(updatedBoot?.categoria, 'EPIs');
    assert.equal(updatedBoot?.ca, '40512');
    assert.equal(updatedBoot?.validadeCa, '2028-09-15');

    const prodCsv = buildProdutosCSV([updatedBoot!]);
    assert.ok(prodCsv.includes(';CA;Validade do CA;Previsão Vencimento CA;'));
    assert.ok(prodCsv.includes('"40512";"15/09/2028";"Vence'));

    const movCsv = buildMovimentacoesCSV(res.created, res.db);
    assert.ok(movCsv.includes(';Categoria;CA;Validade do CA;Previsão Vencimento CA;'));
    assert.ok(movCsv.includes('"40512";"15/09/2028";"Vence'));

    // Ferramental-only CSV must OMIT CA / Validade CA columns completely
    const ferProd = res.db.produtos.find((p) => p.sku === 'FER-012')!;
    const ferCsv = buildProdutosCSV([ferProd]);
    assert.ok(!ferCsv.includes('CA;Validade do CA'));
    assert.ok(!ferCsv.includes('Previsão Vencimento CA'));
    assert.ok(ferCsv.includes(`;"${formatDateOnly(ferProd.validade)}";"`));
    assert.ok(!ferCsv.includes('Vence em'));

    // Mixed CSV keeps CA columns for EPI/EPC but leaves them blank for Ferramental/Geral
    const mixedProdCsv = buildProdutosCSV([updatedBoot!, ferProd]);
    assert.ok(mixedProdCsv.includes(';CA;Validade do CA;Previsão Vencimento CA;'));
    assert.ok(mixedProdCsv.includes(`;"${formatDateOnly(ferProd.validade)}";"";"";"";`));

    const ferMov = res.db.movimentacoes.find((m) => m.produtoId === ferProd.id)!;
    const ferMovCsv = buildMovimentacoesCSV([ferMov], res.db);
    assert.ok(!ferMovCsv.includes('CA;Validade do CA'));
    assert.ok(!ferMovCsv.includes('Previsão Vencimento CA'));
    assert.ok(!ferMovCsv.includes('Vence em'));

    const mixedMovCsv = buildMovimentacoesCSV([...res.created, ferMov], res.db);
    assert.ok(mixedMovCsv.includes(';Categoria;CA;Validade do CA;Previsão Vencimento CA;'));
    assert.ok(mixedMovCsv.includes(';"Ferramentas";"";"";"";'));
  }
});

test('FOR_001 collaborator sizing/demissão fields and movement motivo persist across import, CSV, and reports', () => {
  const now = Date.UTC(2026, 5, 10, 12, 0, 0);
  const db = createDefaultDB(now);

  const mappedColabs = mapImportedRows(
    [
      {
        Matricula: '524402',
        Nome: 'SERGIO SANTOS DE JESUS',
        Cargo: 'OFICIAL DE REDE',
        'Nº. Botina': '41',
        'Nº. Calça': '44',
        'Nº. Camisa': 'G',
        'Data Demissão': '15/11/2026',
      },
    ],
    'colaboradores'
  );
  const merged = mergeImportedRows(db, 'colaboradores', mappedColabs, true);
  const sergio = merged.db.colaboradores.find((c) => c.matricula === '524402');
  assert.ok(sergio);
  assert.equal(sergio.numBotina, '41');
  assert.equal(sergio.numCalca, '44');
  assert.equal(sergio.numCamisa, 'G');
  assert.equal(sergio.dataDemissao, '2026-11-15');

  const colCsv = buildColaboradoresCSV([sergio]);
  assert.ok(colCsv.includes('Nº. Botina;Nº. Calça;Nº. Camisa;Data Demissão'));
  assert.ok(colCsv.includes('"41";"44";"G";"15/11/2026"'));

  const batch = applyBatchMovimentacao(merged.db, {
    tipo: 'Saída',
    colaboradorId: sergio.id,
    fornecedorId: '',
    obs: 'Entrega inicial',
    motivo: 'ENTREGA',
    items: [{ produtoId: 'P001', quantidade: 1 }],
  });
  assert.equal(batch.ok, true);
  if (batch.ok) {
    assert.equal(batch.created[0].motivo, 'ENTREGA');
    const epiRep = buildMaterialReportByColaborador(batch.db, 'epi', {
      colaboradorIds: [sergio.id],
      nowMs: now,
    });
    assert.equal(epiRep.length, 1);
    assert.equal(epiRep[0].entries[0].motivo, 'ENTREGA');
  }
});

test('parseWorkbookBufferExact reads multi-sheet workbooks, auto-skips title banner rows, and preserves timestamps', () => {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Banner title row + blank row before real headers
  const wsMat: XLSX.WorkSheet = {
    A1: { t: 's', v: 'RELATORIO DE MATERIAIS - R2T TELECOMUNICACOES' },
    A3: { t: 's', v: 'SKU' },
    B3: { t: 's', v: 'Material' },
    C3: { t: 's', v: 'CA' },
    D3: { t: 's', v: 'Validade CA' },
    E3: { t: 's', v: 'Saldo' },
    A4: { t: 's', v: 'BOT038' },
    B4: { t: 's', v: 'BOTA DE COURO C/ ELASTICO 38' },
    C4: { t: 's', v: '40512' },
    D4: { t: 'n', v: 46950, z: 'dd/mm/yyyy' }, // 2028-07-16
    E4: { t: 'n', v: 4 },
    '!ref': 'A1:E4',
  };
  XLSX.utils.book_append_sheet(wb, wsMat, 'Materiais');

  // Sheet 2: Movimentacoes with Excel date+time serial
  const wsMov: XLSX.WorkSheet = {
    A1: { t: 's', v: 'Data' },
    B1: { t: 's', v: 'Tipo' },
    C1: { t: 's', v: 'SKU' },
    D1: { t: 's', v: 'Quantidade' },
    E1: { t: 's', v: 'Matricula' },
    F1: { t: 's', v: 'Motivo' },
    A2: { t: 'n', v: 46366 + 9.5 / 24, z: 'dd/mm/yyyy hh:mm' }, // 2026-12-10 09:30
    B2: { t: 's', v: 'Saída' },
    C2: { t: 's', v: 'BOT038' },
    D2: { t: 'n', v: 1 },
    E2: { t: 'n', v: 42, z: '00000' },
    F2: { t: 's', v: 'ENTREGA' },
    '!ref': 'A1:F2',
  };
  XLSX.utils.book_append_sheet(wb, wsMov, 'Movimentacoes');

  const out = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  const parsed = parseWorkbookBufferExact(out, 'banco_original.xlsx');

  assert.deepEqual(parsed.sheetNames, ['Materiais', 'Movimentacoes']);
  assert.equal(parsed.sheets.Materiais.headerRowIndex, 2);
  assert.equal(parsed.sheets.Materiais.rows.length, 1);
  assert.equal(parsed.sheets.Materiais.rows[0].SKU, 'BOT038');
  assert.equal(parsed.sheets.Materiais.rows[0].CA, '40512');
  assert.equal(suggestImportTargetForSheet('Materiais', parsed.sheets.Materiais.headers), 'produtos');

  assert.equal(parsed.sheets.Movimentacoes.rows[0].Matricula, '00042');
  assert.ok(parsed.sheets.Movimentacoes.rows[0].Data.includes('T09:30'));
  assert.equal(
    suggestImportTargetForSheet('Movimentacoes', parsed.sheets.Movimentacoes.headers),
    'movimentacoes'
  );
});

test('partial upsert preserves untouched DB fields and movimentacoes import respects adjustStock option', () => {
  const now = Date.UTC(2026, 5, 10, 12, 0, 0);
  const db = createDefaultDB(now);

  // Partial update on EPI-001 with ONLY SKU, Nome, CA, ValidadeCA -> must NOT wipe estoque=45, preco=14.9, categoria='EPIs'
  const partialRows = mapImportedRows(
    [
      {
        SKU: 'EPI-001',
        Nome: 'Luva de Proteção Nitrílica',
        CA: '99123',
        ValidadeCA: '31/12/2030',
      },
    ],
    'produtos'
  );
  const partialMerged = mergeImportedRows(db, 'produtos', partialRows, true);
  assert.equal(partialMerged.atualizados, 1);
  const updatedProd = partialMerged.db.produtos.find((p) => p.sku === 'EPI-001');
  assert.equal(updatedProd?.estoque, 45);
  assert.equal(updatedProd?.preco, 14.9);
  assert.equal(updatedProd?.categoria, 'EPIs');
  assert.equal(updatedProd?.ca, '99123');
  assert.equal(updatedProd?.validadeCa, '2030-12-31');

  // Movement import with adjustStock = false preserves imported balance (45)
  assert.equal(
    toDateTimeLocalInput(parseFlexibleDateTimeToISO('10/12/2026 09:34')),
    '2026-12-10T09:34'
  );
  const movRows = mapImportedRows(
    [
      {
        Data: '10/12/2026 09:34',
        Tipo: 'Saída',
        SKU: 'EPI-001',
        Material: 'Luva de Proteção Nitrílica',
        Quantidade: '2',
        Matricula: '001042', // tests zero-stripped match against '1042'
        Motivo: 'ENTREGA',
        Obs: 'Carga inicial DB original',
      },
    ],
    'movimentacoes'
  );
  const movNoAdjust = mergeImportedRows(partialMerged.db, 'movimentacoes', movRows, true, {
    adjustStock: false,
  });
  assert.equal(movNoAdjust.inseridos, 1);
  assert.equal(movNoAdjust.db.produtos.find((p) => p.sku === 'EPI-001')?.estoque, 45);
  const createdMov = movNoAdjust.db.movimentacoes[movNoAdjust.db.movimentacoes.length - 1];
  assert.equal(createdMov.colaboradorId, 'C001');
  assert.equal(createdMov.motivo, 'ENTREGA');

  // With adjustStock = true, stock decreases by 2 (45 -> 43)
  const movWithAdjust = mergeImportedRows(partialMerged.db, 'movimentacoes', movRows, true, {
    adjustStock: true,
  });
  assert.equal(movWithAdjust.db.produtos.find((p) => p.sku === 'EPI-001')?.estoque, 43);
});

test('normalizeOriginalJsonDatabase maps Portuguese external JSON exports faithfully', () => {
  const externalDump = {
    materiais: [
      {
        codigo: 'EPI-900',
        descricao: 'Óculos de Proteção Incolor',
        saldo: 12,
        ca: '11223',
        validade_ca: '2029-05-01',
      },
    ],
    funcionarios: [
      {
        matricula: '00525745',
        nome_completo: 'BRUNO HENRIQUE CARVALHO DOS SANTOS',
        cargo: 'ELETRICISTA',
        botina: '40',
      },
    ],
    entregas: [
      {
        data: '10/12/2026 09:34',
        tipo: 'Saída',
        sku: 'EPI-900',
        qtd: 1,
        matricula: '00525745',
        motivo: 'ENTREGA',
      },
    ],
  };

  const normalized = normalizeOriginalJsonDatabase(externalDump);
  assert.ok(normalized);
  assert.equal(normalized.produtos?.length, 1);
  assert.equal(normalized.produtos?.[0].sku, 'EPI-900');
  assert.equal(normalized.produtos?.[0].ca, '11223');
  assert.equal(normalized.colaboradores?.length, 1);
  assert.equal(normalized.colaboradores?.[0].matricula, '00525745');
  assert.equal(normalized.colaboradores?.[0].numBotina, '40');
  assert.equal(normalized.movimentacoes?.length, 1);
  assert.equal(normalized.movimentacoes?.[0].colaboradorId, normalized.colaboradores?.[0].id);
});




