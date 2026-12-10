import { Download, FileSpreadsheet, FileText, ShoppingCart, Upload, Users } from 'lucide-react';
import { useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import type { AuditEntry, EmpresaConfig, MaterialReportGroup } from '../types/warehouse';
import { formatDate } from '../utils/warehouseLogic';
import { PWAInstallButton } from './PWAInstallModal';

interface ConfiguracoesViewProps {
  empresa: EmpresaConfig;
  auditLog: AuditEntry[];
  onSaveEmpresa: (empresa: EmpresaConfig) => void;
  onExportFullPDF: () => void;
  onExportColaboradoresPDF: () => void;
  onExportMaterialGroupPDF: (group: MaterialReportGroup) => void;
  onExportReposicaoPDF: () => void;
  onExportProdutosCSV: () => void;
  onExportMovimentacoesCSV: () => void;
  onExportColaboradoresCSV: () => void;
  onExportBackupJSON: () => void;
  onImportBackupJSON: (file: File) => void;
  onRequestReset: (withSeed: boolean) => void;
}

export function ConfiguracoesView({
  empresa,
  auditLog,
  onSaveEmpresa,
  onExportFullPDF,
  onExportColaboradoresPDF,
  onExportMaterialGroupPDF,
  onExportReposicaoPDF,
  onExportProdutosCSV,
  onExportMovimentacoesCSV,
  onExportColaboradoresCSV,
  onExportBackupJSON,
  onImportBackupJSON,
  onRequestReset,
}: ConfiguracoesViewProps) {
  const [nome, setNome] = useState(empresa.nome);
  const [cnpj, setCnpj] = useState(empresa.cnpj);

  const handleSubmitEmpresa = (e: FormEvent) => {
    e.preventDefault();
    onSaveEmpresa({ nome: nome.trim(), cnpj: cnpj.trim() });
  };

  const handleBackupUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportBackupJSON(file);
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Reports */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-5">
          <div>
            <h2 className="font-display font-semibold text-base text-slate-900">
              Relatórios (PDF e Excel)
            </h2>
            <p className="text-sm text-slate-500 mt-1 leading-relaxed">
              Gere relatórios PDF por colaborador com distinção de categorias (EPI e EPC com CA e Validade do CA, Ferramental e Movimentações Gerais) ou exporte planilhas (.csv).
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={onExportFullPDF}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <FileText className="w-4 h-4" />
              Movimentações Geral (PDF)
            </button>
            <button
              type="button"
              onClick={onExportColaboradoresPDF}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <Users className="w-4 h-4 text-rose-600" />
              Cadastro de Colaboradores (PDF)
            </button>
            <button
              type="button"
              onClick={() => onExportMaterialGroupPDF('epi')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <FileText className="w-4 h-4 text-rose-600" />
              EPI por Colaborador — CA e Validade (PDF)
            </button>
            <button
              type="button"
              onClick={() => onExportMaterialGroupPDF('epc')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <FileText className="w-4 h-4 text-rose-600" />
              EPC por Colaborador — CA e Validade (PDF)
            </button>
            <button
              type="button"
              onClick={() => onExportMaterialGroupPDF('ferramental')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <FileText className="w-4 h-4 text-rose-600" />
              Ferramental por Colaborador (PDF)
            </button>
            <button
              type="button"
              onClick={onExportReposicaoPDF}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <ShoppingCart className="w-4 h-4 text-blue-600" />
              Sugestão de compra (PDF)
            </button>
            <button
              type="button"
              onClick={onExportProdutosCSV}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              Estoque (.csv)
            </button>
            <button
              type="button"
              onClick={onExportMovimentacoesCSV}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4 text-blue-600" />
              Movimentações (.csv)
            </button>
            <button
              type="button"
              onClick={onExportColaboradoresCSV}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
            >
              <FileSpreadsheet className="w-4 h-4 text-slate-600" />
              Colaboradores (.csv)
            </button>
          </div>
        </section>

        {/* Backup */}
        <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between space-y-5">
          <div>
            <h2 className="font-display font-semibold text-base text-slate-900">
              Backup completo do sistema
            </h2>
            <p className="text-sm text-slate-500 mt-1 leading-relaxed">
              Os registros são salvos automaticamente neste navegador. Faça backup regular em JSON para transferir ou arquivar seus dados.
            </p>
          </div>

          <div className="space-y-4">
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={onExportBackupJSON}
                className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-slate-900 hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                Baixar backup (.json)
              </button>

              <label className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg cursor-pointer transition-colors whitespace-nowrap">
                <Upload className="w-4 h-4" />
                Restaurar backup (.json)
                <input
                  type="file"
                  accept=".json"
                  onChange={handleBackupUpload}
                  className="hidden"
                />
              </label>
            </div>

            <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center gap-3 text-xs">
              <button
                type="button"
                onClick={() => onRequestReset(false)}
                className="text-rose-600 hover:underline font-medium"
              >
                Limpar todos os dados
              </button>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <button
                type="button"
                onClick={() => onRequestReset(true)}
                className="text-slate-600 hover:underline"
              >
                Restaurar dados de demonstração
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Mobile App / PWA & APK */}
      <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="max-w-2xl">
          <h2 className="font-display font-semibold text-base text-slate-900">
            Aplicativo no celular (Android / APK)
          </h2>
          <p className="text-sm text-slate-500 mt-1 leading-relaxed">
            Configurado como PWA completo com modo offline e ícones Android. Instale direto no Samsung Galaxy A06 pelo navegador ou empacote em arquivo <strong>.apk</strong> pelo PWABuilder.
          </p>
        </div>
        <div className="shrink-0">
          <PWAInstallButton variant="card" />
        </div>
      </section>

      {/* PDF Header Customization */}
      <section className="bg-white border border-slate-200 rounded-xl p-6">
        <h2 className="font-display font-semibold text-base text-slate-900">
          Cabeçalho da empresa nos comprovantes e etiquetas PDF
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Opcional — quando preenchido, aparece no topo dos relatórios, recibos, crachás e etiquetas gerados em PDF.
        </p>

        <form
          onSubmit={handleSubmitEmpresa}
          className="mt-4 grid grid-cols-1 md:grid-cols-12 gap-3 items-end"
        >
          <div className="md:col-span-6">
            <label
              htmlFor="empresa-nome"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              Nome / Razão social da empresa
            </label>
            <input
              id="empresa-nome"
              type="text"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex: R2T ALMOX.FSA"
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="md:col-span-4">
            <label
              htmlFor="empresa-cnpj"
              className="block text-xs font-medium text-slate-600 mb-1"
            >
              CNPJ
            </label>
            <input
              id="empresa-cnpj"
              type="text"
              value={cnpj}
              onChange={(e) => setCnpj(e.target.value)}
              placeholder="00.000.000/0001-00"
              className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="md:col-span-2">
            <button
              type="submit"
              className="w-full px-4 py-2 text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
            >
              Salvar dados
            </button>
          </div>
        </form>
      </section>

      {/* Audit Log */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-baseline justify-between gap-4">
          <div>
            <h2 className="font-display font-semibold text-base text-slate-900">
              Histórico de auditoria
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Registro automático de alterações de datas, cadastros, movimentações, empréstimos e inventários
            </p>
          </div>
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            {auditLog.length} registros
          </span>
        </div>

        <div className="overflow-x-auto max-h-72 overflow-y-auto">
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500 font-medium">
                <th className="px-6 py-2.5">Data / Hora</th>
                <th className="px-4 py-2.5">Módulo</th>
                <th className="px-4 py-2.5">Ação</th>
                <th className="px-6 py-2.5">Detalhe</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLog.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-6 py-8 text-center text-slate-400">
                    Nenhuma ação registrada ainda.
                  </td>
                </tr>
              ) : (
                auditLog.slice(0, 40).map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-2.5 font-mono text-slate-500 tabular-nums whitespace-nowrap">
                      {formatDate(entry.data)}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 font-medium whitespace-nowrap">
                      {entry.entidade}
                    </td>
                    <td className="px-4 py-2.5 text-slate-800 whitespace-nowrap">
                      {entry.acao}
                    </td>
                    <td className="px-6 py-2.5 text-slate-500">{entry.detalhe}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
