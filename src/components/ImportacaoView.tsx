import {
  Check,
  Download,
  FolderOpen,
  Package,
  Truck,
  UploadCloud,
  Users,
} from 'lucide-react';
import { useRef, useState } from 'react';
import type { ChangeEvent, DragEvent } from 'react';
import * as XLSX from 'xlsx';
import type { ImportTarget, ImportedRow } from '../types/warehouse';
import { mapImportedRows } from '../utils/warehouseLogic';

interface ImportacaoViewProps {
  target: ImportTarget;
  onTargetChange: (target: ImportTarget) => void;
  onConfirmImport: (target: ImportTarget, rows: ImportedRow[], upsert: boolean) => void;
  onNotify: (text: string, type?: 'success' | 'error' | 'info') => void;
}

const TARGET_META: Record<
  ImportTarget,
  { label: string; desc: string; cols: string; keyLabel: string; filename: string }
> = {
  produtos: {
    label: 'Materiais / Produtos',
    desc: 'Importa catálogo, preços e saldos iniciais',
    cols: 'SKU, Nome, Categoria, Unidade, Estoque, Minimo, Preco, Local',
    keyLabel: 'SKU',
    filename: 'Modelo_Materiais_R2T_ALMOX_FSA.xlsx',
  },
  colaboradores: {
    label: 'Colaboradores',
    desc: 'Importa lista de funcionários, matrículas e setores',
    cols: 'Matricula, Nome, Setor, Cargo, Contato, Status',
    keyLabel: 'Matrícula',
    filename: 'Modelo_Colaboradores_R2T_ALMOX_FSA.xlsx',
  },
  fornecedores: {
    label: 'Fornecedores',
    desc: 'Importa parceiros, CNPJs e dados de contato',
    cols: 'CNPJ, Nome, Categoria, Contato, Telefone, Email',
    keyLabel: 'CNPJ',
    filename: 'Modelo_Fornecedores_R2T_ALMOX_FSA.xlsx',
  },
};

export function ImportacaoView({
  target,
  onTargetChange,
  onConfirmImport,
  onNotify,
}: ImportacaoViewProps) {
  const [previewRows, setPreviewRows] = useState<ImportedRow[]>([]);
  const [fileName, setFileName] = useState('');
  const [upsert, setUpsert] = useState(true);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const meta = TARGET_META[target];

  const handleSelectTarget = (next: ImportTarget) => {
    onTargetChange(next);
    setPreviewRows([]);
    setFileName('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleDownloadTemplate = () => {
    let rows: Record<string, unknown>[] = [];
    if (target === 'produtos') {
      rows = [
        {
          SKU: 'MAT-001',
          Nome: 'Capacete de Segurança Aba Frontal',
          Categoria: 'EPIs',
          Unidade: 'UN',
          Estoque: 30,
          Minimo: 10,
          Preco: 28.5,
          Local: 'A2-P01',
        },
      ];
    } else if (target === 'colaboradores') {
      rows = [
        {
          Matricula: '2050',
          Nome: 'João Pedro Ferreira',
          Setor: 'Manutenção',
          Cargo: 'Eletricista',
          Contato: '(11) 99999-8888',
          Status: 'Ativo',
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
          const parsed = JSON.parse(String(result)) as
            | Record<string, unknown>[]
            | Record<string, Record<string, unknown>[]>;
          rawList = Array.isArray(parsed) ? parsed : (parsed[target] ?? []);
        } else {
          const data = new Uint8Array(result as ArrayBuffer);
          const workbook = XLSX.read(data, { type: 'array' });
          const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
          rawList = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, {
            defval: '',
          });
        }

        if (!rawList.length) {
          setPreviewRows([]);
          onNotify('Arquivo vazio ou sem linhas válidas.', 'error');
          return;
        }

        const mapped = mapImportedRows(rawList, target);
        setPreviewRows(mapped);
        if (!mapped.length) {
          onNotify(
            'Não foi possível identificar as colunas esperadas. Baixe a planilha modelo.',
            'error'
          );
        } else {
          onNotify(`${mapped.length} registros lidos. Confira a prévia antes de gravar.`);
        }
      } catch {
        setPreviewRows([]);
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

  const columns = previewRows.length > 0 ? Object.keys(previewRows[0]) : [];

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
      {/* Step 1 */}
      <div>
        <h2 className="font-display font-semibold text-base text-slate-900">
          1. Escolha o tipo de cadastro
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Aceita planilhas Excel (.xlsx, .xls), CSV exportado de bancos de dados SQL/ERP (.csv) ou JSON (.json).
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
            2. Baixe a planilha modelo (opcional)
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

      {/* Step 3 Preview */}
      {previewRows.length > 0 && (
        <div className="pt-5 border-t border-slate-200 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h3 className="font-display font-semibold text-sm text-slate-900">
              3. Pré-visualização{' '}
              <span className="font-mono font-normal text-slate-500 tabular-nums">
                ({previewRows.length} registros)
              </span>
            </h3>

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

          <div className="overflow-x-auto border border-slate-200 rounded-lg max-h-72">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                <tr>
                  {columns.map((col) => (
                    <th key={col} className="px-4 py-2.5 font-medium capitalize whitespace-nowrap">
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {previewRows.slice(0, 50).map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/70">
                    {columns.map((col) => (
                      <td key={col} className="px-4 py-2 text-slate-700 whitespace-nowrap">
                        {String((row as Record<string, unknown>)[col] ?? '')}
                      </td>
                    ))}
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

          <div className="flex justify-end gap-2.5">
            <button
              type="button"
              onClick={() => handleSelectTarget(target)}
              className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => {
                onConfirmImport(target, previewRows, upsert);
                setPreviewRows([]);
                setFileName('');
              }}
              className="inline-flex items-center gap-2 px-5 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors"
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
