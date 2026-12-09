import test from 'node:test';
import assert from 'node:assert/strict';
import { createDefaultDB } from './seed';
import {
  applyBatchMovimentacao,
  applyInventarioAdjustments,
  buildMovimentacoesCSV,
  buildProdutosCSV,
  computeCategoryBreakdown,
  computeDashboardKPIs,
  computeEAN13CheckDigit,
  computePurchaseSuggestions,
  createEmprestimo,
  devolverEmprestimo,
  filterColaboradores,
  filterFornecedores,
  filterMovimentacoes,
  filterProdutos,
  formatDateOnly,
  generateEAN13,
  generateNextMatricula,
  generateNextSKU,
  getExpiryStatus,
  isValidEAN13,
  mapImportedRows,
  mergeImportedRows,
  parseNumberBR,
  resolveScannedCode,
  rollbackMovimentacao,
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

test('resolveScannedCode matches R2T QR payloads, SKU, EAN-13, matricula, and CNPJ', () => {
  const db = createDefaultDB(Date.UTC(2026, 5, 10, 12, 0, 0));

  const byQrProd = resolveScannedCode(db, 'R2T:PROD:EPI-001');
  assert.equal(byQrProd.kind, 'produto');
  if (byQrProd.kind === 'produto') assert.equal(byQrProd.item.id, 'P001');

  const byEan = resolveScannedCode(db, '7891000001028');
  assert.equal(byEan.kind, 'produto');
  if (byEan.kind === 'produto') assert.equal(byEan.item.sku, 'FER-012');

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
});
