import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  Database,
  Download,
  FolderOpen,
  Layers,
  Package,
  SlidersHorizontal,
  Truck,
  UploadCloud,
  Users,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import * as XLSX from 'xlsx';
import type {
  ImportTarget,
  ImportedRow,
  NewMovimentacaoImportRow,
  WarehouseDB,
} from '../types/warehouse';
import {
  type ParsedSheetResult,
  type ParsedWorkbook,
  parseWorkbookBufferExact,
} from '../utils/spreadsheetReader';
import {
  IMPORT_FIELD_SPECS,
  detectImportColumnMap,
  formatDate,
  formatDateOnly,
  mapImportedRows,
  normalizeOriginalJsonDatabase,
  normalizeText,
  suggestImportTargetForSheet,
} from '../utils/warehouseLogic';

interface DetectedSheetBatch {
  sheetName: string;
  target: ImportTarget;
  rows: ImportedRow[];
}

interface ImportacaoViewProps {
  target: ImportTarget;
  db?: Pick<WarehouseDB, 'produtos' | 'colaboradores' | 'fornecedores'>;
  onTargetChange: (target: ImportTarget) => void;
  onConfirmImport: (
    target: ImportTarget,
    rows: ImportedRow[],
    upsert: boolean,
    options?: { adjustStock?: boolean }
  ) => void;
  onConfirmBatchImport?: (
    batches: DetectedSheetBatch[],
    upsert: boolean,
    options?: { adjustStock?: boolean }
  ) => void;
  onRestoreJsonDatabase?: (dbData: Partial<WarehouseDB>) => void;
  onNotify: (text: string, type?: 'success' | 'error' | 'info') => void;
}

const TARGET_META: Record<
  ImportTarget,
  {
    label: string;
    desc: string;
    cols: string;
    keyField: string;
    keyLabel: string;
    filename: string;
  }
> = {
  produtos: {
    label: 'Materiais / Produtos',
    desc: 'Catálogo, saldos, lote, validade, CA e validade do CA originais',
    cols: 'SKU, CodigoBarras, Nome, Categoria, Unidade, Estoque, Minimo, Preco, Local, Lote, Validade, CA, ValidadeCA, DataCadastro',
    keyField: 'sku',
    keyLabel: 'SKU',
    filename: 'Modelo_Materiais_R2T_ALMOX_FSA.xlsx',
  },
  colaboradores: {
    label: 'Colaboradores',
    desc: 'Matrículas (com zeros à esquerda), setores, medidas EPI/uniforme e demissão',
    cols: 'Matricula, Nome, Setor, Cargo, Contato, Status, NumBotina, NumCalca, NumCamisa, DataDemissao, DataCadastro',
    keyField: 'matricula',
    keyLabel: 'Matrícula',
    filename: 'Modelo_Colaboradores_R2T_ALMOX_FSA.xlsx',
  },
  fornecedores: {
    label: 'Fornecedores',
    desc: 'Parceiros, CNPJs, sites e dados de contato originais',
    cols: 'CNPJ, Nome, Categoria, Contato, Telefone, Email, Site, DataCadastro',
    keyField: 'cnpj',
    keyLabel: 'CNPJ',
    filename: 'Modelo_Fornecedores_R2T_ALMOX_FSA.xlsx',
  },
  movimentacoes: {
    label: 'Movimentações / Histórico',
    desc: 'Entregas, saídas, entradas e histórico original de EPI, EPC e ferramentas',
    cols: 'Data, Tipo, SKU, Material, Quantidade, Matricula, Colaborador, Fornecedor, Motivo, CA, ValidadeCA, Obs',
    keyField: 'id',
    keyLabel: 'ID / Registro',
    filename: 'Modelo_Movimentacoes_R2T_ALMOX_FSA.xlsx',
  },
};

const TARGET_ORDER: Record<ImportTarget, number> = {
  produtos: 0,
  colaboradores: 1,
  fornecedores: 2,
  movimentacoes: 3,
};

const MONO_PREVIEW_FIELDS = new Set([
  'id',
  'sku',
  'codigoBarras',
  'produtoSku',
  'produtoEan',
  'matricula',
  'colaboradorMatricula',
  'cnpj',
  'fornecedorCnpj',
  'data',
  'dataCadastro',
  'dataDemissao',
  'validade',
  'ca',
  'validadeCa',
  'telefone',
  'contato',
  'numBotina',
  'numCalca',
  'numCamisa',
  'quantidade',
]);

function extractJsonRecords(parsed: unknown, target: ImportTarget): Record<string, unknown>[] {
  if (Array.isArray(parsed)) {
    return parsed.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'));
  }
  if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    const container =
      obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)
        ? (obj.data as Record<string, unknown>)
        : obj;

    const aliasMap: Record<ImportTarget, string[]> = {
      produtos: ['produtos', 'materiais', 'items', 'itens', 'estoque'],
      colaboradores: ['colaboradores', 'funcionarios', 'equipe', 'empregados'],
      fornecedores: ['fornecedores', 'parceiros'],
      movimentacoes: ['movimentacoes', 'movimentos', 'saidas', 'entregas', 'historico'],
    };

    for (const key of aliasMap[target]) {
      const arr = container[key];
      if (Array.isArray(arr)) {
        return arr.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'));
      }
    }
    const firstArray = Object.values(container).find((v) => Array.isArray(v));
    if (Array.isArray(firstArray)) {
      return firstArray.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'));
    }
  }
  return [];
}

function formatPreviewValue(field: string, rawVal: unknown): string {
  if (rawVal === undefined || rawVal === null || rawVal === '') return '-';
  if (field === 'data') return formatDate(String(rawVal));
  if (
    field === 'dataCadastro' ||
    field === 'dataDemissao' ||
    field === 'validade' ||
    field === 'validadeCa'
  ) {
    return formatDateOnly(String(rawVal));
  }
  return String(rawVal);
}

export function ImportacaoView({
  target,
  db,
  onTargetChange,
  onConfirmImport,
  onConfirmBatchImport,
  onRestoreJsonDatabase,
  onNotify,
}: ImportacaoViewProps) {
  const [workbook, setWorkbook] = useState<ParsedWorkbook | null>(null);
  const [selectedSheet, setSelectedSheet] = useState('');
  const [currentSheet, setCurrentSheet] = useState<ParsedSheetResult | null>(null);
  const [rawHeaders, setRawHeaders] = useState<string[]>([]);
  const [rawRecords, setRawRecords] = useState<Record<string, unknown>[]>([]);
  const [columnMap, setColumnMap] = useState<Record<string, string>>({});
  const [fileName, setFileName] = useState('');
  const [upsert, setUpsert] = useState(true);
  const [adjustStock, setAdjustStock] = useState(false);
  const [jsonParsed, setJsonParsed] = useState<unknown>(null);
  const [jsonDbCandidate, setJsonDbCandidate] = useState<Partial<WarehouseDB> | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const meta = TARGET_META[target];
  const fieldSpecs = IMPORT_FIELD_SPECS[target];

  const previewRows = useMemo(
    () => (rawRecords.length > 0 ? mapImportedRows(rawRecords, target, columnMap) : []),
    [rawRecords, target, columnMap]
  );

  const detectedSheetBatches = useMemo<DetectedSheetBatch[]>(() => {
    if (!workbook) return [];
    const batches: DetectedSheetBatch[] = [];
    for (const name of workbook.sheetNames) {
      const sheet = workbook.sheets[name];
      if (!sheet || sheet.rows.length === 0) continue;
      const suggested = suggestImportTargetForSheet(name, sheet.headers);
      if (!suggested) continue;
      const rows = mapImportedRows(sheet.rows, suggested);
      if (rows.length > 0) {
        batches.push({ sheetName: name, target: suggested, rows });
      }
    }
    return batches.sort((a, b) => TARGET_ORDER[a.target] - TARGET_ORDER[b.target]);
  }, [workbook]);

  const movUnmatchedProductCount = useMemo(() => {
    if (target !== 'movimentacoes' || !db || previewRows.length === 0) return 0;
    const batchProdutoRows = detectedSheetBatches
      .filter((b) => b.target === 'produtos')
      .flatMap((b) => b.rows as Array<{ sku?: string; codigoBarras?: string; nome?: string; id?: string }>);

    const allKnownProds = [...db.produtos, ...batchProdutoRows];
    return (previewRows as NewMovimentacaoImportRow[]).filter((row) => {
      const hasId = row.produtoId && allKnownProds.some((p) => p.id === row.produtoId);
      if (hasId) return false;
      const skuLow = row.produtoSku?.trim().toLowerCase();
      if (skuLow && allKnownProds.some((p) => (p.sku ?? '').trim().toLowerCase() === skuLow)) {
        return false;
      }
      const eanNorm = row.produtoEan?.replace(/\D/g, '').replace(/^0+/, '') ?? '';
      if (
        eanNorm.length >= 6 &&
        allKnownProds.some((p) => (p.codigoBarras ?? '').replace(/\D/g, '').replace(/^0+/, '') === eanNorm)
      ) {
        return false;
      }
      const normName = row.produtoNome ? normalizeText(row.produtoNome) : '';
      if (normName && allKnownProds.some((p) => normalizeText(p.nome ?? '') === normName)) {
        return false;
      }
      return true;
    }).length;
  }, [target, db, previewRows, detectedSheetBatches]);

  const resetLoadedFile = () => {
    setWorkbook(null);
    setSelectedSheet('');
    setCurrentSheet(null);
    setRawHeaders([]);
    setRawRecords([]);
    setColumnMap({});
    setFileName('');
    setJsonParsed(null);
    setJsonDbCandidate(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const applyLoadedRecords = (
    rows: Record<string, unknown>[],
    headers: string[],
    effectiveTarget: ImportTarget
  ) => {
    const autoMap = detectImportColumnMap(headers, effectiveTarget);
    setRawHeaders(headers);
    setRawRecords(rows);
    setColumnMap(autoMap);
    return mapImportedRows(rows, effectiveTarget, autoMap);
  };

  const handleSelectTarget = (next: ImportTarget) => {
    onTargetChange(next);
    if (workbook) {
      const matchingSheetName = workbook.sheetNames.find((name) => {
        const sheet = workbook.sheets[name];
        return sheet && suggestImportTargetForSheet(name, sheet.headers) === next;
      });
      const sheetNameToUse = matchingSheetName || selectedSheet || workbook.sheetNames[0];
      const sheetObj = workbook.sheets[sheetNameToUse];
      if (sheetObj) {
        setSelectedSheet(sheetNameToUse);
        setCurrentSheet(sheetObj);
        applyLoadedRecords(sheetObj.rows, sheetObj.headers, next);
        return;
      }
    }
    if (jsonParsed) {
      const nextRows = extractJsonRecords(jsonParsed, next);
      const nextHeaders = Array.from(
        new Set(nextRows.flatMap((row) => (row && typeof row === 'object' ? Object.keys(row) : [])))
      );
      applyLoadedRecords(nextRows, nextHeaders, next);
      return;
    }
    resetLoadedFile();
  };

  const handleSelectSheet = (sheetName: string) => {
    if (!workbook) return;
    const sheetObj = workbook.sheets[sheetName];
    if (!sheetObj) return;
    setSelectedSheet(sheetName);
    setCurrentSheet(sheetObj);

    const suggested = suggestImportTargetForSheet(sheetName, sheetObj.headers);
    const nextTarget = suggested ?? target;
    if (nextTarget !== target) {
      onTargetChange(nextTarget);
    }
    applyLoadedRecords(sheetObj.rows, sheetObj.headers, nextTarget);
  };

  const handleChangeHeaderRow = (headerRowIndex: number) => {
    if (!workbook || !selectedSheet) return;
    const reparsed = workbook.reparseSheet(selectedSheet, headerRowIndex);
    workbook.sheets[selectedSheet] = reparsed;
    setCurrentSheet(reparsed);
    applyLoadedRecords(reparsed.rows, reparsed.headers, target);
  };

  const handleDownloadTemplate = () => {
    let rows: Record<string, unknown>[] = [];
    let sheetLabel = 'Modelo';
    if (target === 'produtos') {
      sheetLabel = 'Materiais';
      rows = [
        {
          SKU: 'EPI-001',
          CodigoBarras: '7891000001011',
          Nome: 'Capacete de Segurança Aba Frontal',
          Categoria: 'EPIs',
          Unidade: 'UN',
          Estoque: 30,
          Minimo: 10,
          Preco: 28.5,
          Local: 'A2-P01',
          Lote: 'LT-2026',
          Validade: '31/12/2029',
          CA: '31469',
          ValidadeCA: '20/10/2028',
          DataCadastro: '15/03/2025',
        },
      ];
    } else if (target === 'colaboradores') {
      sheetLabel = 'Colaboradores';
      rows = [
        {
          Matricula: '002050',
          Nome: 'João Pedro Ferreira',
          Setor: 'Manutenção',
          Cargo: 'Eletricista',
          Contato: '(75) 99999-8888',
          Status: 'Ativo',
          NumBotina: '41',
          NumCalca: '44',
          NumCamisa: 'G',
          DataDemissao: '',
          DataCadastro: '10/01/2024',
        },
      ];
    } else if (target === 'fornecedores') {
      sheetLabel = 'Fornecedores';
      rows = [
        {
          CNPJ: '45.123.456/0001-88',
          Nome: 'Comercial Alpha Ferramentas Ltda',
          Categoria: 'Ferramentas',
          Contato: 'Fernanda',
          Telefone: '(75) 3222-1100',
          Email: 'vendas@alpha.com.br',
          Site: 'https://www.alpha.com.br',
          DataCadastro: '20/02/2024',
        },
      ];
    } else {
      sheetLabel = 'Movimentacoes';
      rows = [
        {
          Data: '10/12/2026 09:34',
          Tipo: 'Saída',
          SKU: 'EPI-001',
          Material: 'Capacete de Segurança Aba Frontal',
          Quantidade: 1,
          Matricula: '002050',
          Colaborador: 'João Pedro Ferreira',
          Fornecedor: '',
          Motivo: 'ENTREGA',
          CA: '31469',
          ValidadeCA: '20/10/2028',
          Obs: 'Ficha SESMT 2026',
        },
      ];
    }

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sheetLabel);
    XLSX.writeFile(wb, meta.filename);
    onNotify(`Planilha modelo ${meta.filename} baixada.`);
  };

  const processFile = (file: File) => {
    setFileName(file.name);
    const lower = file.name.toLowerCase();
    const reader = new FileReader();

    reader.onload = (evt) => {
      try {
        const result = evt.target?.result;
        if (!result) {
          onNotify('Não foi possível ler o arquivo selecionado.', 'error');
          return;
        }

        if (lower.endsWith('.json')) {
          const parsed = JSON.parse(String(result));
          setWorkbook(null);
          setSelectedSheet('');
          setCurrentSheet(null);
          setJsonParsed(parsed);

          const normalizedDb = normalizeOriginalJsonDatabase(parsed);
          setJsonDbCandidate(normalizedDb);

          let effectiveTarget = target;
          let rawList = extractJsonRecords(parsed, effectiveTarget);
          if (!rawList.length && normalizedDb) {
            const firstPopulated = (
              ['produtos', 'colaboradores', 'fornecedores', 'movimentacoes'] as const
            ).find((k) => extractJsonRecords(parsed, k).length > 0);
            if (firstPopulated) {
              effectiveTarget = firstPopulated;
              onTargetChange(firstPopulated);
              rawList = extractJsonRecords(parsed, firstPopulated);
            }
          }

          if (!rawList.length && !normalizedDb) {
            setRawHeaders([]);
            setRawRecords([]);
            setColumnMap({});
            onNotify('Arquivo JSON vazio ou sem registros válidos.', 'error');
            return;
          }

          const headers = Array.from(
            new Set(rawList.flatMap((row) => (row && typeof row === 'object' ? Object.keys(row) : [])))
          );
          const mappedPreview = applyLoadedRecords(rawList, headers, effectiveTarget);

          if (normalizedDb) {
            const totalDbItems =
              (normalizedDb.produtos?.length ?? 0) +
              (normalizedDb.colaboradores?.length ?? 0) +
              (normalizedDb.fornecedores?.length ?? 0) +
              (normalizedDb.movimentacoes?.length ?? 0);
            onNotify(
              `Banco JSON original carregado (${totalDbItems} registros). Você pode restaurar tudo ou conferir aba por aba.`
            );
          } else if (!mappedPreview.length) {
            onNotify(
              'Arquivo carregado. Associe abaixo a coluna principal do banco de dados para liberar a importação.',
              'info'
            );
          } else {
            onNotify(
              `${mappedPreview.length} registros lidos com valores originais preservados.`
            );
          }
          return;
        }

        setJsonParsed(null);
        setJsonDbCandidate(null);
        const wb = parseWorkbookBufferExact(result as ArrayBuffer, file.name);
        if (!wb.sheetNames.length) {
          resetLoadedFile();
          onNotify('Nenhuma aba encontrada no arquivo.', 'error');
          return;
        }

        // Choose sheet that matches current target if available; otherwise pick first non-empty sheet
        const matchedSheetName = wb.sheetNames.find((name) => {
          const s = wb.sheets[name];
          return s && s.rows.length > 0 && suggestImportTargetForSheet(name, s.headers) === target;
        });
        const firstNonEmpty =
          wb.sheetNames.find((name) => (wb.sheets[name]?.rows.length ?? 0) > 0) ??
          wb.sheetNames[0];
        const chosenName = matchedSheetName || firstNonEmpty;
        const chosenSheet = wb.sheets[chosenName];

        setWorkbook(wb);
        setSelectedSheet(chosenName);
        setCurrentSheet(chosenSheet);

        if (!chosenSheet || !chosenSheet.rows.length) {
          setRawHeaders([]);
          setRawRecords([]);
          setColumnMap({});
          onNotify('Planilha vazia ou sem linhas de dados válidas.', 'error');
          return;
        }

        let effectiveTarget = target;
        const currentMap = detectImportColumnMap(chosenSheet.headers, target);
        const suggested = suggestImportTargetForSheet(chosenName, chosenSheet.headers);
        if (suggested && suggested !== target && Object.keys(currentMap).length <= 1) {
          effectiveTarget = suggested;
          onTargetChange(suggested);
        }

        const mappedPreview = applyLoadedRecords(
          chosenSheet.rows,
          chosenSheet.headers,
          effectiveTarget
        );

        if (wb.sheetNames.length > 1) {
          onNotify(
            `Arquivo com ${wb.sheetNames.length} abas lido. Aba ativa: "${chosenName}" (${mappedPreview.length} registros).`
          );
        } else if (!mappedPreview.length) {
          onNotify(
            'Arquivo carregado. Verifique a linha de cabeçalho ou associe a coluna obrigatória abaixo.',
            'info'
          );
        } else {
          onNotify(
            `${mappedPreview.length} registros lidos com valores originais preservados. Confira a prévia antes de gravar.`
          );
        }
      } catch {
        resetLoadedFile();
        onNotify(
          'Erro ao ler o arquivo. Verifique se é .xlsx, .xls, .csv ou .json válido.',
          'error'
        );
      }
    };

    if (lower.endsWith('.json')) {
      reader.readAsText(file, 'utf-8');
    } else {
      reader.readAsArrayBuffer(file);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  const handleColumnMapChange = (field: string, headerName: string) => {
    setColumnMap((prev) => ({
      ...prev,
      [field]: headerName,
    }));
  };

  const missingKeyCount = useMemo(() => {
    if (!previewRows.length || target === 'movimentacoes') return 0;
    return previewRows.filter((row) => {
      const val = String((row as Record<string, unknown>)[meta.keyField] ?? '').trim();
      return val === '' || (meta.keyField === 'cnpj' && val === 'Não informado');
    }).length;
  }, [previewRows, meta.keyField, target]);

  const previewColumns = useMemo(() => {
    if (!previewRows.length) return [];
    const sampleKeys = new Set(Object.keys(previewRows[0]));
    return fieldSpecs.filter(
      (spec) => Boolean(columnMap[spec.field]) || (spec.field !== 'id' && sampleKeys.has(spec.field))
    );
  }, [previewRows, fieldSpecs, columnMap]);

  const hasMultiSheetBatches = detectedSheetBatches.length >= 2 && Boolean(onConfirmBatchImport);
  const batchIncludesMovimentacoes = detectedSheetBatches.some((b) => b.target === 'movimentacoes');

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
      {/* Step 1 */}
      <div>
        <h2 className="font-display font-semibold text-base text-slate-900">
          1. Escolha o tipo de cadastro ou histórico
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Importação fiel ao banco de dados original: preserva matrículas (inclusive zeros à esquerda), CA, validades, medidas, datas/horas e atualizações parciais sem sobrescrever campos omitidos.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-4">
          {(
            [
              { id: 'produtos', icon: Package },
              { id: 'colaboradores', icon: Users },
              { id: 'fornecedores', icon: Truck },
              { id: 'movimentacoes', icon: ArrowLeftRight },
            ] as const
          ).map(({ id, icon: Icon }) => {
            const active = target === id;
            const info = TARGET_META[id];
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleSelectTarget(id)}
                aria-pressed={active}
                className={`p-4 rounded-lg border text-left transition-colors ${
                  active
                    ? 'border-blue-600 bg-blue-50/60 text-blue-900'
                    : 'border-slate-200 bg-white hover:bg-slate-50 text-slate-800'
                }`}
              >
                <div className="flex items-center gap-2 font-display font-semibold text-sm">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      active ? 'text-blue-600' : 'text-slate-500'
                    }`}
                  />
                  <span>{info.label}</span>
                </div>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">{info.desc}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 2 */}
      <div className="pt-5 border-t border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h3 className="font-display font-semibold text-sm text-slate-900">
            2. Envie o arquivo do banco original (único ou multi-abas) ou baixe a planilha modelo
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            Colunas aceitas:{' '}
            <span className="font-mono text-slate-700">{meta.cols}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadTemplate}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start md:self-auto"
        >
          <Download className="w-4 h-4 text-emerald-600" />
          Baixar modelo (.xlsx)
        </button>
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors ${
          isDragging
            ? 'border-blue-500 bg-blue-50/50'
            : 'border-slate-300 bg-slate-50/50 hover:border-slate-400'
        }`}
      >
        <UploadCloud className="w-9 h-9 text-blue-600 mx-auto mb-3" />
        <p className="text-sm font-medium text-slate-800">
          Arraste seu arquivo aqui ou clique para selecionar
        </p>
        <p className="text-xs text-slate-500 mt-1 mb-4 font-mono">
          {fileName
            ? `Arquivo carregado: ${fileName}`
            : 'Formatos: .xlsx (uma ou várias abas), .xls, .csv, .json'}
        </p>

        <input
          ref={fileInputRef}
          id="import-file-input"
          type="file"
          accept=".xlsx,.xls,.csv,.json"
          onChange={handleFileChange}
          className="hidden"
        />
        <label
          htmlFor="import-file-input"
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium rounded-lg cursor-pointer transition-colors"
        >
          <FolderOpen className="w-4 h-4" />
          Escolher arquivo
        </label>
      </div>

      {/* Full JSON database banner */}
      {jsonDbCandidate && onRestoreJsonDatabase && (
        <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-blue-950">
            <Database className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">
                Banco de dados JSON completo detectado
              </p>
              <p className="text-blue-800 mt-0.5">
                Materiais: <strong className="font-mono">{jsonDbCandidate.produtos?.length ?? 0}</strong> · Colaboradores:{' '}
                <strong className="font-mono">{jsonDbCandidate.colaboradores?.length ?? 0}</strong> · Fornecedores:{' '}
                <strong className="font-mono">{jsonDbCandidate.fornecedores?.length ?? 0}</strong> · Movimentações:{' '}
                <strong className="font-mono">{jsonDbCandidate.movimentacoes?.length ?? 0}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onRestoreJsonDatabase(jsonDbCandidate);
              resetLoadedFile();
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Check className="w-3.5 h-3.5" />
            Importar banco JSON completo
          </button>
        </div>
      )}

      {/* Multi-sheet Excel batch banner */}
      {hasMultiSheetBatches && (
        <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-emerald-950">
            <Layers className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">
                Planilha multi-abas reconhecida ({detectedSheetBatches.length} abas do banco original)
              </p>
              <p className="text-emerald-800 mt-0.5">
                {detectedSheetBatches
                  .map((b) => `${b.sheetName} → ${TARGET_META[b.target].label} (${b.rows.length})`)
                  .join(' · ')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onConfirmBatchImport?.(detectedSheetBatches, upsert, { adjustStock });
              resetLoadedFile();
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Check className="w-3.5 h-3.5" />
            Importar todas as abas ({detectedSheetBatches.length})
          </button>
        </div>
      )}

      {/* Step 3 Mapping & Preview */}
      {(rawRecords.length > 0 || (workbook && workbook.sheetNames.length > 0)) && (
        <div className="pt-5 border-t border-slate-200 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-display font-semibold text-sm text-slate-900">
                3. Conferência das colunas e pré-visualização{' '}
                <span className="font-mono font-normal text-slate-500 tabular-nums">
                  ({previewRows.length} de {rawRecords.length} registros)
                </span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Os valores abaixo são mantidos exatamente como constam no banco original.
              </p>
            </div>

            <div className="flex flex-col sm:items-end gap-1.5">
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 select-none">
                <input
                  type="checkbox"
                  checked={upsert}
                  onChange={(e) => setUpsert(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                Atualizar registros já existentes (mesmo {meta.keyLabel})
              </label>

              {(target === 'movimentacoes' || batchIncludesMovimentacoes) && (
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 select-none">
                  <input
                    type="checkbox"
                    checked={adjustStock}
                    onChange={(e) => setAdjustStock(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  Ajustar saldo atual em estoque com as movimentações importadas
                </label>
              )}
            </div>
          </div>

          {/* Sheet & Header Row selectors */}
          {workbook && (workbook.sheetNames.length > 1 || (currentSheet?.rowCandidates.length ?? 0) > 1) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/70">
              {workbook.sheetNames.length > 1 && (
                <label className="block space-y-1">
                  <span className="block text-[11px] font-medium text-slate-600">
                    Aba / Planilha do arquivo ({workbook.sheetNames.length} abas)
                  </span>
                  <select
                    aria-label="Selecionar aba da planilha"
                    value={selectedSheet}
                    onChange={(e) => handleSelectSheet(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {workbook.sheetNames.map((name) => {
                      const s = workbook.sheets[name];
                      const suggested = s ? suggestImportTargetForSheet(name, s.headers) : null;
                      return (
                        <option key={name} value={name}>
                          {name} ({s?.rows.length ?? 0} linhas{suggested ? ` · ${TARGET_META[suggested].label}` : ''})
                        </option>
                      );
                    })}
                  </select>
                </label>
              )}

              {currentSheet && currentSheet.rowCandidates.length > 1 && (
                <label className="block space-y-1">
                  <span className="block text-[11px] font-medium text-slate-600">
                    Linha dos cabeçalhos de coluna
                  </span>
                  <select
                    aria-label="Selecionar linha do cabeçalho"
                    value={currentSheet.headerRowIndex}
                    onChange={(e) => handleChangeHeaderRow(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {currentSheet.rowCandidates.map((cand) => (
                      <option key={cand.rowIndex} value={cand.rowIndex}>
                        Linha {cand.lineNumber}: {cand.preview}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          )}

          {/* Column mapping panel */}
          {rawHeaders.length > 0 && (
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600" />
                <span>
                  Correspondência das colunas do arquivo original ({rawHeaders.length} colunas detectadas)
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                {fieldSpecs.map((spec) => (
                  <label key={spec.field} className="block space-y-1">
                    <span className="block text-[11px] font-medium text-slate-600">
                      {spec.label}
                      {spec.required ? ' *' : ''}
                    </span>
                    <select
                      aria-label={`Coluna do arquivo para ${spec.label}`}
                      value={columnMap[spec.field] ?? ''}
                      onChange={(e) => handleColumnMapChange(spec.field, e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="">— Não importar —</option>
                      {rawHeaders.map((header) => (
                        <option key={header} value={header}>
                          {header}
                        </option>
                      ))}
                    </select>
                  </label>
                ))}
              </div>
            </div>
          )}

          {rawRecords.length > 0 && previewRows.length === 0 && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 text-xs">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>
                {target === 'movimentacoes' ? (
                  <>
                    Nenhum registro válido encontrado porque não há coluna associada a{' '}
                    <strong>Material / EPI / EPC</strong> (ou SKU / Código de Barras). Selecione acima a coluna correspondente.
                  </>
                ) : (
                  <>
                    Nenhum registro válido encontrado porque o campo obrigatório{' '}
                    <strong>{fieldSpecs.find((f) => f.field === 'nome')?.label ?? 'Nome'}</strong> não está associado a uma coluna preenchida. Selecione acima a coluna correspondente no seu arquivo.
                  </>
                )}
              </span>
            </div>
          )}

          {previewRows.length > 0 && missingKeyCount > 0 && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 text-xs">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>
                Atenção: <strong>{missingKeyCount}</strong> registro(s) estão com{' '}
                <strong>{meta.keyLabel}</strong> em branco. Se o seu banco de dados possui essa coluna com outro nome, selecione-a acima para manter o código original.
              </span>
            </div>
          )}

          {target === 'movimentacoes' && previewRows.length > 0 && movUnmatchedProductCount > 0 && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-lg border border-amber-200 bg-amber-50 text-amber-900 text-xs">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
              <span>
                <strong>{movUnmatchedProductCount}</strong> movimentação(ões) citam materiais ainda não cadastrados no estoque atual e serão ignoradas se você gravar apenas esta aba. Importe a aba de{' '}
                <strong>Materiais / Produtos</strong> antes (ou use <strong>Importar todas as abas</strong> acima).
              </span>
            </div>
          )}

          {previewRows.length > 0 && (
            <>
              <div className="overflow-x-auto border border-slate-200 rounded-lg max-h-72">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                    <tr>
                      {previewColumns.map((spec) => (
                        <th key={spec.field} className="px-4 py-2.5 font-medium whitespace-nowrap">
                          {spec.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {previewRows.slice(0, 50).map((row, idx) => (
                      <tr key={idx} className="hover:bg-slate-50/70">
                        {previewColumns.map((spec) => {
                          const rawVal = (row as Record<string, unknown>)[spec.field];
                          const text = formatPreviewValue(spec.field, rawVal);
                          return (
                            <td
                              key={spec.field}
                              className={`px-4 py-2 text-slate-700 whitespace-nowrap ${
                                MONO_PREVIEW_FIELDS.has(spec.field) ? 'font-mono tabular-nums' : ''
                              }`}
                            >
                              {text}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {previewRows.length > 50 && (
                <p className="text-xs text-slate-500 font-mono">
                  Exibindo os primeiros 50 de {previewRows.length} registros.
                </p>
              )}
            </>
          )}

          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={resetLoadedFile}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={previewRows.length === 0}
              onClick={() => {
                onConfirmImport(target, previewRows, upsert, { adjustStock });
                resetLoadedFile();
              }}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors"
            >
              <Check className="w-4 h-4" />
              Confirmar e gravar no R2T ALMOX.FSA
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
