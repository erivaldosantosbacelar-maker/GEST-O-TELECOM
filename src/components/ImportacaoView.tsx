import {
  AlertTriangle,
  Check,
  Download,
  FolderOpen,
  Package,
  SlidersHorizontal,
  Truck,
  UploadCloud,
  Users,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import * as XLSX from 'xlsx';
import type { ImportTarget, ImportedRow } from '../types/warehouse';
import { parseSpreadsheetBufferExact } from '../utils/spreadsheetReader';
import {
  IMPORT_FIELD_SPECS,
  detectImportColumnMap,
  mapImportedRows,
} from '../utils/warehouseLogic';

interface ImportacaoViewProps {
  target: ImportTarget;
  onTargetChange: (target: ImportTarget) => void;
  onConfirmImport: (target: ImportTarget, rows: ImportedRow[], upsert: boolean) => void;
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
    desc: 'Importa catálogo, preços e saldos iniciais sem alterar códigos',
    cols: 'SKU, CodigoBarras, Nome, Categoria, Unidade, Estoque, Minimo, Preco, Local, DataCadastro',
    keyField: 'sku',
    keyLabel: 'SKU',
    filename: 'Modelo_Materiais_R2T_ALMOX_FSA.xlsx',
  },
  colaboradores: {
    label: 'Colaboradores',
    desc: 'Importa funcionários mantendo matrículas, setores e datas originais',
    cols: 'Matricula, Nome, Setor, Cargo, Contato, Status, DataCadastro',
    keyField: 'matricula',
    keyLabel: 'Matrícula',
    filename: 'Modelo_Colaboradores_R2T_ALMOX_FSA.xlsx',
  },
  fornecedores: {
    label: 'Fornecedores',
    desc: 'Importa parceiros, CNPJs, sites e dados de contato originais',
    cols: 'CNPJ, Nome, Categoria, Contato, Telefone, Email, Site, DataCadastro',
    keyField: 'cnpj',
    keyLabel: 'CNPJ',
    filename: 'Modelo_Fornecedores_R2T_ALMOX_FSA.xlsx',
  },
};

const MONO_PREVIEW_FIELDS = new Set([
  'id',
  'sku',
  'codigoBarras',
  'matricula',
  'cnpj',
  'dataCadastro',
  'validade',
  'telefone',
  'contato',
]);

function extractJsonRecords(parsed: unknown, target: ImportTarget): Record<string, unknown>[] {
  if (Array.isArray(parsed)) {
    return parsed.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'));
  }
  if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    const direct = obj[target];
    if (Array.isArray(direct)) {
      return direct.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'));
    }
    const firstArray = Object.values(obj).find((v) => Array.isArray(v));
    if (Array.isArray(firstArray)) {
      return firstArray.filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'));
    }
  }
  return [];
}

export function ImportacaoView({
  target,
  onTargetChange,
  onConfirmImport,
  onNotify,
}: ImportacaoViewProps) {
  const [rawHeaders, setRawHeaders] = useState<string[]>([]);
  const [rawRecords, setRawRecords] = useState<Record<string, unknown>[]>([]);
  const [columnMap, setColumnMap] = useState<Record<string, string>>({});
  const [fileName, setFileName] = useState('');
  const [upsert, setUpsert] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const meta = TARGET_META[target];
  const fieldSpecs = IMPORT_FIELD_SPECS[target];

  const previewRows = useMemo(
    () => (rawRecords.length > 0 ? mapImportedRows(rawRecords, target, columnMap) : []),
    [rawRecords, target, columnMap]
  );

  const resetLoadedFile = () => {
    setRawHeaders([]);
    setRawRecords([]);
    setColumnMap({});
    setFileName('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSelectTarget = (next: ImportTarget) => {
    onTargetChange(next);
    resetLoadedFile();
  };

  const handleDownloadTemplate = () => {
    let rows: Record<string, unknown>[] = [];
    if (target === 'produtos') {
      rows = [
        {
          SKU: 'MAT-001',
          CodigoBarras: '7891000001011',
          Nome: 'Capacete de Segurança Aba Frontal',
          Categoria: 'EPIs',
          Unidade: 'UN',
          Estoque: 30,
          Minimo: 10,
          Preco: 28.5,
          Local: 'A2-P01',
          DataCadastro: '15/03/2025',
        },
      ];
    } else if (target === 'colaboradores') {
      rows = [
        {
          Matricula: '002050',
          Nome: 'João Pedro Ferreira',
          Setor: 'Manutenção',
          Cargo: 'Eletricista',
          Contato: '(11) 99999-8888',
          Status: 'Ativo',
          DataCadastro: '10/01/2024',
        },
      ];
    } else {
      rows = [
        {
          CNPJ: '45.123.456/0001-88',
          Nome: 'Comercial Alpha Ferramentas Ltda',
          Categoria: 'Ferramentas',
          Contato: 'Fernanda',
          Telefone: '(11) 3222-1100',
          Email: 'vendas@alpha.com.br',
          Site: 'https://www.alpha.com.br',
          DataCadastro: '20/02/2024',
        },
      ];
    }

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Modelo');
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

        let rawList: Record<string, unknown>[] = [];
        if (lower.endsWith('.json')) {
          const parsed = JSON.parse(String(result));
          rawList = extractJsonRecords(parsed, target);
        } else {
          rawList = parseSpreadsheetBufferExact(result as ArrayBuffer, file.name);
        }

        if (!rawList.length) {
          setRawHeaders([]);
          setRawRecords([]);
          setColumnMap({});
          onNotify('Arquivo vazio ou sem linhas válidas.', 'error');
          return;
        }

        const headers = Array.from(
          new Set(rawList.flatMap((row) => (row && typeof row === 'object' ? Object.keys(row) : [])))
        );
        const autoMap = detectImportColumnMap(headers, target);
        const mappedPreview = mapImportedRows(rawList, target, autoMap);

        setRawHeaders(headers);
        setRawRecords(rawList);
        setColumnMap(autoMap);

        if (!mappedPreview.length) {
          onNotify(
            'Arquivo carregado. Associe abaixo a coluna de Nome do banco de dados para liberar a importação.',
            'info'
          );
        } else {
          onNotify(
            `${mappedPreview.length} registros lidos com valores originais preservados. Confira a prévia antes de gravar.`
          );
        }
      } catch {
        setRawHeaders([]);
        setRawRecords([]);
        setColumnMap({});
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
    if (!previewRows.length) return 0;
    return previewRows.filter((row) => {
      const val = String((row as Record<string, unknown>)[meta.keyField] ?? '').trim();
      return val === '' || (meta.keyField === 'cnpj' && val === 'Não informado');
    }).length;
  }, [previewRows, meta.keyField]);

  const previewColumns = useMemo(() => {
    if (!previewRows.length) return [];
    const sampleKeys = new Set(Object.keys(previewRows[0]));
    return fieldSpecs.filter(
      (spec) => Boolean(columnMap[spec.field]) || (spec.field !== 'id' && sampleKeys.has(spec.field))
    );
  }, [previewRows, fieldSpecs, columnMap]);

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
      {/* Step 1 */}
      <div>
        <h2 className="font-display font-semibold text-base text-slate-900">
          1. Escolha o tipo de cadastro
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Importação fiel ao banco de dados interno: preserva matrículas (inclusive zeros à esquerda), códigos, datas e demais campos originais sem alterar nada.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
          {(
            [
              { id: 'produtos', icon: Package },
              { id: 'colaboradores', icon: Users },
              { id: 'fornecedores', icon: Truck },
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
            2. Envie o arquivo do banco interno ou baixe a planilha modelo
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            Colunas principais:{' '}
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
          {fileName ? `Arquivo carregado: ${fileName}` : 'Formatos: .xlsx, .xls, .csv, .json'}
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

      {/* Step 3 Mapping & Preview */}
      {rawRecords.length > 0 && (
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
                Os valores abaixo são copiados exatamente como constam no arquivo original.
              </p>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 select-none">
              <input
                type="checkbox"
                checked={upsert}
                onChange={(e) => setUpsert(e.target.checked)}
                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
              />
              Atualizar registros já existentes (mesmo {meta.keyLabel})
            </label>
          </div>

          {/* Column mapping panel */}
          <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <SlidersHorizontal className="w-3.5 h-3.5 text-blue-600" />
              <span>Correspondência das colunas do arquivo original ({rawHeaders.length} colunas detectadas)</span>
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

          {previewRows.length === 0 && (
            <div className="flex items-start gap-2.5 p-3.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-800 text-xs">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <span>
                Nenhum registro válido encontrado porque o campo obrigatório{' '}
                <strong>{fieldSpecs.find((f) => f.field === 'nome')?.label ?? 'Nome'}</strong> não está associado a uma coluna preenchida. Selecione acima a coluna correspondente no seu arquivo.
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
                          const text = rawVal === undefined || rawVal === null || rawVal === '' ? '-' : String(rawVal);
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
                onConfirmImport(target, previewRows, upsert);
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
