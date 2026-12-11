import { useCallback, useEffect, useMemo, useState } from 'react';
import { CategoriasView } from './components/CategoriasView';
import { CodeLabelModal } from './components/CodeLabelModal';
import type { CodeLabelTarget } from './components/CodeLabelModal';
import { ColaboradoresView } from './components/ColaboradoresView';
import { ConfiguracoesView } from './components/ConfiguracoesView';
import { ConfirmDialog } from './components/ConfirmDialog';
import { DashboardView } from './components/DashboardView';
import { EditMovimentacaoModal } from './components/EditMovimentacaoModal';
import { EmprestimosView } from './components/EmprestimosView';
import {
  ColaboradorModal,
  FornecedorModal,
  ProdutoModal,
} from './components/EntityModals';
import { EtiquetasView } from './components/EtiquetasView';
import { FornecedoresView } from './components/FornecedoresView';
import { ImportacaoView } from './components/ImportacaoView';
import { InventarioView } from './components/InventarioView';
import { MovimentacaoModal } from './components/MovimentacaoModal';
import { MovimentacoesView } from './components/MovimentacoesView';
import { ProdutosView } from './components/ProdutosView';
import { ScannerModal } from './components/ScannerModal';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { OfflineIndicator } from './components/PWAInstallModal';
import { ToastContainer } from './components/ToastContainer';
import type {
  AllFilters,
  CartItem,
  Colaborador,
  EmpresaConfig,
  Emprestimo,
  Fornecedor,
  ImportTarget,
  ImportedRow,
  MaterialReportGroup,
  Movimentacao,
  Produto,
  RouteId,
  TipoMovimentacao,
  ToastMessage,
  WarehouseDB,
} from './types/warehouse';
import {
  generateColaboradoresPDF,
  generateMaterialGroupPDF,
  generateMovimentacoesPDF,
  generateReposicaoPDF,
} from './utils/pdfGenerator';
import {
  createDefaultDB,
  createEmptyDB,
  createInitialFilters,
} from './utils/seed';
import {
  hydrateWarehouseDB,
  loadWarehouseDB,
  saveWarehouseDB,
} from './utils/storage';
import {
  appendAudit,
  applyBatchMovimentacao,
  applyInventarioAdjustments,
  buildColaboradoresCSV,
  buildMovimentacoesCSV,
  buildProdutosCSV,
  createEmprestimo,
  devolverEmprestimo,
  formatDateOnly,
  genId,
  isEmprestimoAtrasado,
  mergeImportedRows,
  normalizeOriginalJsonDatabase,
  rollbackMovimentacao,
  triggerFileDownload,
  updateMovimentacao,
} from './utils/warehouseLogic';
import type { InventarioCountItem } from './utils/warehouseLogic';

const ROUTE_TITLES: Record<RouteId, string> = {
  dashboard: 'Dashboard Geral',
  movimentacoes: 'Movimentações e PDF',
  emprestimos: 'Empréstimos e Cautelas',
  inventario: 'Inventário e Conferência',
  produtos: 'Materiais e Estoque',
  colaboradores: 'Colaboradores',
  fornecedores: 'Fornecedores',
  etiquetas: 'Etiquetas e Códigos',
  importacao: 'Importar Planilha',
  categorias: 'Categorias e Setores',
  configuracoes: 'Relatórios e Backup',
};

type ActiveModal =
  | null
  | {
      type: 'produto';
      item?: Produto | null;
      presetCode?: string;
      presetName?: string;
      presetLookupSource?: string;
      presetCategoria?: string;
    }
  | { type: 'colaborador'; item?: Colaborador | null }
  | { type: 'fornecedor'; item?: Fornecedor | null }
  | { type: 'edit_movimentacao'; mov: Movimentacao }
  | { type: 'code_label'; target: CodeLabelTarget }
  | { type: 'scanner' }
  | {
      type: 'movimentacao';
      colaboradorId?: string;
      produtoId?: string;
      tipo?: TipoMovimentacao;
    };

interface ConfirmState {
  title: string;
  message: string;
  confirmLabel: string;
  variant: 'danger' | 'primary';
  onConfirm: () => void;
}

export default function App() {
  const [db, setDb] = useState<WarehouseDB>(() => loadWarehouseDB());
  const [route, setRoute] = useState<RouteId>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [filters, setFilters] = useState<AllFilters>(() => createInitialFilters());
  const [importTarget, setImportTarget] = useState<ImportTarget>('produtos');
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    saveWarehouseDB(db);
  }, [db]);

  const notify = useCallback(
    (text: string, type: ToastMessage['type'] = 'success') => {
      const id = genId('T');
      setToasts((prev) => [...prev, { id, text, type }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const alertCount = useMemo(
    () => db.produtos.filter((p) => Number(p.estoque) <= Number(p.minimo)).length,
    [db.produtos]
  );

  const overdueLoansCount = useMemo(
    () => (db.emprestimos ?? []).filter((e) => isEmprestimoAtrasado(e)).length,
    [db.emprestimos]
  );

  const handleNavigate = (next: RouteId) => {
    setRoute(next);
    setSidebarOpen(false);
  };

  const updateFilter = <S extends keyof AllFilters, K extends keyof AllFilters[S]>(
    section: S,
    key: K,
    value: AllFilters[S][K]
  ) => {
    setFilters((prev) => ({
      ...prev,
      [section]: {
        ...prev[section],
        [key]: value,
      },
    }));
  };

  const clearSectionFilter = <S extends keyof AllFilters>(section: S) => {
    const fresh = createInitialFilters();
    setFilters((prev) => ({
      ...prev,
      [section]: fresh[section],
    }));
  };

  const jumpToMovimentacoesFilter = (
    field: 'materialNome' | 'colaboradorNome' | 'fornecedorNome',
    value: string
  ) => {
    const freshMov = createInitialFilters().movimentacoes;
    freshMov[field] = value;
    setFilters((prev) => ({
      ...prev,
      movimentacoes: freshMov,
    }));
    handleNavigate('movimentacoes');
  };

  const jumpToImport = (target: ImportTarget) => {
    setImportTarget(target);
    handleNavigate('importacao');
  };

  // CRUD Handlers
  const handleSaveProduto = (data: Omit<Produto, 'id'>, existingId?: string) => {
    setDb((prev) => {
      const categorias = prev.categorias.includes(data.categoria)
        ? prev.categorias
        : [...prev.categorias, data.categoria];

      const auditLog = appendAudit(
        prev.auditLog ?? [],
        existingId ? 'Material atualizado' : 'Material cadastrado',
        'Material',
        `${data.sku} — ${data.nome} (Cad. ${formatDateOnly(data.dataCadastro)})`
      );

      if (existingId) {
        return {
          ...prev,
          categorias,
          auditLog,
          produtos: prev.produtos.map((p) =>
            p.id === existingId ? { id: existingId, ...data } : p
          ),
        };
      }
      return {
        ...prev,
        categorias,
        auditLog,
        produtos: [...prev.produtos, { id: genId('P'), ...data }],
      };
    });
    setActiveModal(null);
    notify(existingId ? 'Material atualizado com sucesso.' : 'Material cadastrado com sucesso.');
  };

  const handleDeleteProduto = (produto: Produto) => {
    setConfirmState({
      title: 'Excluir material',
      message: `Deseja realmente excluir "${produto.nome}" (${produto.sku})? As movimentações antigas permanecerão no histórico como material removido.`,
      confirmLabel: 'Excluir',
      variant: 'danger',
      onConfirm: () => {
        setDb((prev) => ({
          ...prev,
          produtos: prev.produtos.filter((p) => p.id !== produto.id),
          auditLog: appendAudit(
            prev.auditLog ?? [],
            'Material excluído',
            'Material',
            `${produto.sku} — ${produto.nome}`
          ),
        }));
        setConfirmState(null);
        notify('Material excluído.', 'info');
      },
    });
  };

  const handleSaveColaborador = (data: Omit<Colaborador, 'id'>, existingId?: string) => {
    setDb((prev) => {
      const setores = prev.setores.includes(data.setor)
        ? prev.setores
        : [...prev.setores, data.setor];

      const auditLog = appendAudit(
        prev.auditLog ?? [],
        existingId ? 'Colaborador atualizado' : 'Colaborador cadastrado',
        'Colaborador',
        `Mat. ${data.matricula} — ${data.nome} (Cad. ${formatDateOnly(data.dataCadastro)})`
      );

      if (existingId) {
        return {
          ...prev,
          setores,
          auditLog,
          colaboradores: prev.colaboradores.map((c) =>
            c.id === existingId ? { id: existingId, ...data } : c
          ),
        };
      }
      return {
        ...prev,
        setores,
        auditLog,
        colaboradores: [...prev.colaboradores, { id: genId('C'), ...data }],
      };
    });
    setActiveModal(null);
    notify(
      existingId ? 'Colaborador atualizado com sucesso.' : 'Colaborador cadastrado com sucesso.'
    );
  };

  const handleDeleteColaborador = (colaborador: Colaborador) => {
    setConfirmState({
      title: 'Excluir colaborador',
      message: `Deseja realmente excluir "${colaborador.nome}" (Mat. ${colaborador.matricula})?`,
      confirmLabel: 'Excluir',
      variant: 'danger',
      onConfirm: () => {
        setDb((prev) => ({
          ...prev,
          colaboradores: prev.colaboradores.filter((c) => c.id !== colaborador.id),
          auditLog: appendAudit(
            prev.auditLog ?? [],
            'Colaborador excluído',
            'Colaborador',
            `Mat. ${colaborador.matricula} — ${colaborador.nome}`
          ),
        }));
        setConfirmState(null);
        notify('Colaborador excluído.', 'info');
      },
    });
  };

  const handleSaveFornecedor = (data: Omit<Fornecedor, 'id'>, existingId?: string) => {
    setDb((prev) => {
      const categorias = prev.categorias.includes(data.categoria)
        ? prev.categorias
        : [...prev.categorias, data.categoria];

      const auditLog = appendAudit(
        prev.auditLog ?? [],
        existingId ? 'Fornecedor atualizado' : 'Fornecedor cadastrado',
        'Fornecedor',
        `${data.nome} (${data.cnpj}) · Cad. ${formatDateOnly(data.dataCadastro)}`
      );

      if (existingId) {
        return {
          ...prev,
          categorias,
          auditLog,
          fornecedores: prev.fornecedores.map((f) =>
            f.id === existingId ? { id: existingId, ...data } : f
          ),
        };
      }
      return {
        ...prev,
        categorias,
        auditLog,
        fornecedores: [...prev.fornecedores, { id: genId('F'), ...data }],
      };
    });
    setActiveModal(null);
    notify(
      existingId ? 'Fornecedor atualizado com sucesso.' : 'Fornecedor cadastrado com sucesso.'
    );
  };

  const handleDeleteFornecedor = (fornecedor: Fornecedor) => {
    setConfirmState({
      title: 'Excluir fornecedor',
      message: `Deseja realmente excluir "${fornecedor.nome}" (${fornecedor.cnpj})?`,
      confirmLabel: 'Excluir',
      variant: 'danger',
      onConfirm: () => {
        setDb((prev) => ({
          ...prev,
          fornecedores: prev.fornecedores.filter((f) => f.id !== fornecedor.id),
          auditLog: appendAudit(
            prev.auditLog ?? [],
            'Fornecedor excluído',
            'Fornecedor',
            `${fornecedor.nome} (${fornecedor.cnpj})`
          ),
        }));
        setConfirmState(null);
        notify('Fornecedor excluído.', 'info');
      },
    });
  };

  const handleBatchMovimentacao = (
    payload: {
      tipo: TipoMovimentacao;
      colaboradorId: string;
      fornecedorId: string;
      obs: string;
      motivo?: string;
      items: CartItem[];
      timestamp?: string;
    },
    shouldGeneratePdf: boolean
  ): Movimentacao[] | null => {
    const result = applyBatchMovimentacao(db, payload);
    if (!result.ok) {
      notify(result.error, 'error');
      return null;
    }

    setDb(result.db);
    const total = result.created.length;
    notify(
      `${payload.tipo} registrada para ${total} ${total === 1 ? 'material' : 'materiais'}.`
    );

    if (shouldGeneratePdf) {
      const colab = result.db.colaboradores.find((c) => c.id === payload.colaboradorId) ?? null;
      generateMovimentacoesPDF({
        list: result.created,
        db: result.db,
        forcedColab: colab,
      });
      notify('Comprovante PDF por categoria com assinatura gerado.', 'info');
    }

    return result.created;
  };

  const handleUpdateMovimentacao = (
    movId: string,
    patch: {
      data: string;
      tipo: TipoMovimentacao;
      quantidade: number;
      colaboradorId: string;
      fornecedorId: string;
      obs: string;
    }
  ): boolean => {
    const res = updateMovimentacao(db, movId, patch);
    if (!res.ok) {
      notify(res.error, 'error');
      return false;
    }
    setDb(res.db);
    notify('Movimentação atualizada e saldo recalculado.');
    return true;
  };

  const handleDeleteMovimentacao = (mov: Movimentacao) => {
    const prod = db.produtos.find((p) => p.id === mov.produtoId);
    setConfirmState({
      title: 'Estornar e excluir movimentação',
      message: `Ao excluir esta ${mov.tipo.toLowerCase()} de ${mov.quantidade} ${prod?.unidade ?? 'un'} (${prod?.nome ?? 'material removido'}), o saldo em estoque será estornado automaticamente.`,
      confirmLabel: 'Estornar e excluir',
      variant: 'danger',
      onConfirm: () => {
        setDb((prev) => rollbackMovimentacao(prev, mov.id));
        setConfirmState(null);
        notify('Movimentação excluída e saldo estornado.', 'info');
      },
    });
  };

  // Empréstimos / Cautelas
  const handleCreateEmprestimo = (payload: {
    produtoId: string;
    colaboradorId: string;
    quantidade: number;
    dataRetirada: string;
    dataPrevisao: string;
    baixarEstoque: boolean;
    obs: string;
  }): boolean => {
    const res = createEmprestimo(db, payload);
    if (!res.ok) {
      notify(res.error, 'error');
      return false;
    }
    setDb(res.db);
    notify('Empréstimo (cautela) registrado com sucesso.');
    return true;
  };

  const handleDevolverEmprestimo = (
    empId: string,
    dataDevolucao: string,
    condicao: string
  ) => {
    setDb((prev) => devolverEmprestimo(prev, empId, dataDevolucao, condicao));
    notify('Devolução registrada e saldo atualizado.');
  };

  const handleDeleteEmprestimo = (emp: Emprestimo) => {
    const prod = db.produtos.find((p) => p.id === emp.produtoId);
    setConfirmState({
      title: 'Excluir registro de cautela',
      message:
        emp.status === 'Em aberto' && emp.baixarEstoque
          ? `Esta cautela de ${emp.quantidade} ${prod?.unidade ?? ''} (${prod?.nome ?? 'material'}) está em aberto. Deseja excluir e retornar o saldo ao estoque?`
          : `Deseja excluir o registro de cautela ${emp.id}?`,
      confirmLabel: 'Excluir',
      variant: 'danger',
      onConfirm: () => {
        setDb((prev) => {
          const nextProdutos =
            emp.status === 'Em aberto' && emp.baixarEstoque
              ? prev.produtos.map((p) =>
                  p.id === emp.produtoId
                    ? { ...p, estoque: Math.round((Number(p.estoque) + Number(emp.quantidade)) * 1000) / 1000 }
                    : p
                )
              : prev.produtos;
          return {
            ...prev,
            produtos: nextProdutos,
            emprestimos: (prev.emprestimos ?? []).filter((e) => e.id !== emp.id),
            auditLog: appendAudit(
              prev.auditLog ?? [],
              'Cautela excluída',
              'Empréstimo',
              `${emp.id} (${prod?.nome ?? 'material'})`
            ),
          };
        });
        setConfirmState(null);
        notify('Registro de cautela excluído.', 'info');
      },
    });
  };

  // Inventário
  const handleApplyInventario = (
    counts: InventarioCountItem[],
    responsavelId: string,
    obs: string
  ): boolean => {
    const res = applyInventarioAdjustments(db, counts, responsavelId, obs);
    if (!res.ok) {
      notify(res.error, 'error');
      return false;
    }
    setDb(res.db);
    notify(
      res.adjustedCount > 0
        ? `Inventário salvo: ${res.adjustedCount} ${res.adjustedCount === 1 ? 'ajuste aplicado' : 'ajustes aplicados'} no estoque.`
        : 'Inventário salvo: nenhuma divergência encontrada.'
    );
    return true;
  };

  const handleConfirmImport = (
    target: ImportTarget,
    rows: ImportedRow[],
    upsert: boolean,
    options?: { adjustStock?: boolean }
  ) => {
    const res = mergeImportedRows(db, target, rows, upsert, options);
    setDb({
      ...res.db,
      auditLog: appendAudit(
        res.db.auditLog ?? [],
        'Importação de planilha',
        'Sistema',
        `${target}: ${res.inseridos} novos, ${res.atualizados} atualizados`
      ),
    });
    const parts = [`${res.inseridos} novos`, `${res.atualizados} atualizados`];
    if (res.ignorados > 0) parts.push(`${res.ignorados} ignorados`);
    notify(`Importação concluída: ${parts.join(', ')}.`);
    handleNavigate(target);
  };

  const handleConfirmBatchImport = (
    batches: Array<{ target: ImportTarget; sheetName: string; rows: ImportedRow[] }>,
    upsert: boolean,
    options?: { adjustStock?: boolean }
  ) => {
    const order: Record<ImportTarget, number> = {
      produtos: 0,
      colaboradores: 1,
      fornecedores: 2,
      movimentacoes: 3,
    };
    const sorted = [...batches].sort((a, b) => order[a.target] - order[b.target]);
    let workingDb = db;
    let totalIns = 0;
    let totalAtu = 0;
    let totalIgn = 0;
    const summaryParts: string[] = [];

    for (const batch of sorted) {
      const res = mergeImportedRows(workingDb, batch.target, batch.rows, upsert, options);
      workingDb = res.db;
      totalIns += res.inseridos;
      totalAtu += res.atualizados;
      totalIgn += res.ignorados;
      summaryParts.push(`${batch.sheetName}: +${res.inseridos}/~${res.atualizados}`);
    }

    setDb({
      ...workingDb,
      auditLog: appendAudit(
        workingDb.auditLog ?? [],
        'Importação multi-abas',
        'Sistema',
        summaryParts.join(' · ')
      ),
    });
    const totals = [`${totalIns} novos`, `${totalAtu} atualizados`];
    if (totalIgn > 0) totals.push(`${totalIgn} ignorados`);
    notify(`Importação multi-abas concluída (${sorted.length} abas): ${totals.join(', ')}.`);
    handleNavigate('dashboard');
  };

  const handleRestoreJsonDatabase = (dbData: Partial<WarehouseDB>) => {
    const hydrated = hydrateWarehouseDB(dbData);
    setDb({
      ...hydrated,
      auditLog: appendAudit(
        hydrated.auditLog ?? [],
        'Banco JSON importado',
        'Sistema',
        `Materiais: ${hydrated.produtos.length} · Colab.: ${hydrated.colaboradores.length} · Mov.: ${hydrated.movimentacoes.length}`
      ),
    });
    notify('Banco de dados JSON original importado com sucesso.');
    handleNavigate('dashboard');
  };

  const handleAddTag = (key: 'categorias' | 'setores', value: string) => {
    const exists = db[key].some((item) => item.toLowerCase() === value.toLowerCase());
    if (exists) {
      notify('Este item já está cadastrado.', 'error');
      return;
    }
    setDb((prev) => ({
      ...prev,
      [key]: [...prev[key], value],
    }));
    notify(key === 'categorias' ? 'Categoria adicionada.' : 'Setor adicionado.');
  };

  const handleRemoveTag = (key: 'categorias' | 'setores', index: number) => {
    if (db[key].length <= 1) {
      notify('Mantenha pelo menos 1 item cadastrado.', 'error');
      return;
    }
    setDb((prev) => ({
      ...prev,
      [key]: prev[key].filter((_, idx) => idx !== index),
    }));
    notify('Item removido.', 'info');
  };

  const handleGeneratePDF = (list: Movimentacao[]) => {
    if (!list.length) {
      notify('Nenhuma movimentação encontrada para gerar o PDF.', 'error');
      return;
    }
    generateMovimentacoesPDF({
      list,
      db,
      activeFilter: route === 'movimentacoes' ? filters.movimentacoes : undefined,
    });
    notify('Relatório PDF com assinatura gerado.');
  };

  const handleExportReposicaoPDF = () => {
    const ok = generateReposicaoPDF(db);
    if (!ok) {
      notify('Nenhum material abaixo ou no nível mínimo.', 'info');
      return;
    }
    notify('Solicitação de compra (PDF) gerada.');
  };

  const handleExportProdutosCSV = (list: Produto[]) => {
    const csv = buildProdutosCSV(list);
    triggerFileDownload(
      new Blob([csv], { type: 'text/csv;charset=utf-8;' }),
      `R2T_ALMOX_FSA_materiais_${new Date().toISOString().slice(0, 10)}.csv`
    );
    notify('Planilha de materiais exportada.');
  };

  const handleExportMovimentacoesCSV = (list: Movimentacao[]) => {
    const csv = buildMovimentacoesCSV(list, db);
    triggerFileDownload(
      new Blob([csv], { type: 'text/csv;charset=utf-8;' }),
      `R2T_ALMOX_FSA_movimentacoes_${new Date().toISOString().slice(0, 10)}.csv`
    );
    notify('Planilha de movimentações exportada.');
  };

  const handleGenerateColaboradoresPDF = (list: Colaborador[], useActiveFilter = false) => {
    if (!list.length) {
      notify('Nenhum colaborador encontrado para gerar o relatório.', 'error');
      return;
    }
    generateColaboradoresPDF({
      list,
      db,
      activeFilter: useActiveFilter ? filters.colaboradores : undefined,
    });
    notify('Relatório de cadastro de colaboradores (PDF) gerado.');
  };

  const handleGenerateMaterialGroupPDF = (
    group: MaterialReportGroup,
    colaboradorIds?: string[],
    movimentacaoIds?: string[]
  ) => {
    const labelMap: Record<MaterialReportGroup, string> = {
      epi: 'EPI',
      epc: 'EPC',
      ferramental: 'Ferramental',
    };
    const singleColab =
      colaboradorIds?.length === 1
        ? db.colaboradores.find((c) => c.id === colaboradorIds[0])
        : null;
    const ok = generateMaterialGroupPDF(group, db, { colaboradorIds, movimentacaoIds });
    if (!ok) {
      notify(
        singleColab
          ? `Nenhuma retirada ou cautela de ${labelMap[group]} registrada para ${singleColab.nome}.`
          : `Nenhuma retirada ou cautela de ${labelMap[group]} registrada para os colaboradores selecionados.`,
        'info'
      );
      return;
    }
    const scopeText = singleColab ? ` de ${singleColab.nome}` : ' por colaborador';
    notify(
      group === 'ferramental'
        ? `Relatório PDF de Ferramental${scopeText} gerado.`
        : `Relatório PDF de ${labelMap[group]}${scopeText} (com CA e Validade do CA) gerado.`
    );
  };

  const handleExportColaboradoresCSV = (list: Colaborador[]) => {
    if (!list.length) {
      notify('Nenhum colaborador encontrado para exportar.', 'error');
      return;
    }
    const csv = buildColaboradoresCSV(list);
    triggerFileDownload(
      new Blob([csv], { type: 'text/csv;charset=utf-8;' }),
      `R2T_ALMOX_FSA_colaboradores_${new Date().toISOString().slice(0, 10)}.csv`
    );
    notify('Planilha de colaboradores exportada.');
  };

  const handleExportBackupJSON = () => {
    triggerFileDownload(
      new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' }),
      `R2T_ALMOX_FSA_Backup_${new Date().toISOString().slice(0, 10)}.json`
    );
    notify('Backup JSON baixado.');
  };

  const handleImportBackupJSON = (file: File) => {
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const parsed = JSON.parse(String(evt.target?.result ?? ''));
        const normalized = normalizeOriginalJsonDatabase(parsed);
        if (!normalized) {
          throw new Error('Formato inválido');
        }
        setDb(hydrateWarehouseDB(normalized));
        notify('Backup / banco de dados JSON restaurado com sucesso.');
        handleNavigate('dashboard');
      } catch {
        notify('Arquivo de backup JSON inválido.', 'error');
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleSaveEmpresa = (empresa: EmpresaConfig) => {
    setDb((prev) => ({
      ...prev,
      empresa,
      auditLog: appendAudit(
        prev.auditLog ?? [],
        'Dados da empresa salvos',
        'Sistema',
        empresa.nome || 'Cabeçalho padrão R2T ALMOX.FSA'
      ),
    }));
    notify('Dados da empresa salvos para PDFs e etiquetas.');
  };

  const handleRequestReset = (withSeed: boolean) => {
    setConfirmState({
      title: withSeed ? 'Restaurar dados de demonstração' : 'Limpar todos os dados',
      message: withSeed
        ? 'Seus dados atuais serão substituídos pelos registros iniciais de demonstração. Deseja continuar?'
        : 'Todos os materiais, colaboradores, fornecedores, movimentações e empréstimos serão apagados permanentemente. Faça um backup antes se precisar guardar seus registros.',
      confirmLabel: withSeed ? 'Restaurar' : 'Apagar tudo',
      variant: withSeed ? 'primary' : 'danger',
      onConfirm: () => {
        setDb(withSeed ? createDefaultDB() : createEmptyDB());
        setFilters(createInitialFilters());
        setConfirmState(null);
        handleNavigate('dashboard');
        notify(
          withSeed ? 'Dados de demonstração restaurados.' : 'Todos os dados foram limpos.',
          'info'
        );
      },
    });
  };

  return (
    <div className="min-h-screen h-screen flex flex-col bg-[#5c0d1e] text-slate-900 overflow-hidden">
      <Sidebar
        currentRoute={route}
        onNavigate={handleNavigate}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        alertCount={alertCount}
        overdueLoansCount={overdueLoansCount}
      />

      <TopBar
        currentRoute={route}
        onNavigate={handleNavigate}
        onOpenMobileMenu={() => setSidebarOpen(true)}
        alertCount={alertCount}
        overdueLoansCount={overdueLoansCount}
      />

      {/* Main Scrollable Viewport with Warehouse Stock Background */}
      <div className="relative flex-1 flex flex-col overflow-hidden bg-[#5c0d1e]">
        <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
          <img
            src="/src/assets/images/warehouse_stock_bg_1796826947500.jpg"
            alt=""
            aria-hidden="true"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center"
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-b from-[#3d0814]/70 via-[#5c0d1e]/48 to-[#2c050d]/72"
          />
        </div>

        <main className="relative z-10 flex-1 overflow-y-auto p-4 sm:p-6 lg:p-8">
          <div className="max-w-7xl mx-auto">
            <div className="flex items-center gap-2 text-sm mb-5 drop-shadow-xs">
              <span className="text-rose-100 font-medium">R2T ALMOX.FSA</span>
              <span aria-hidden="true" className="text-rose-200/70">
                /
              </span>
              <h1 className="font-display font-semibold text-base sm:text-lg text-white">
                {ROUTE_TITLES[route]}
              </h1>
            </div>
            {route === 'dashboard' && (
              <DashboardView
                db={db}
                onNavigate={handleNavigate}
                onOpenMovimentacao={(preset) =>
                  setActiveModal({ type: 'movimentacao', ...preset })
                }
                onFilterCriticalProdutos={() => {
                  setFilters((prev) => ({
                    ...prev,
                    produtos: { query: '', categoria: '', estoque: 'critico' },
                  }));
                  handleNavigate('produtos');
                }}
                onFilterExpiringProdutos={() => {
                  setFilters((prev) => ({
                    ...prev,
                    produtos: { query: '', categoria: '', estoque: 'vencendo' },
                  }));
                  handleNavigate('produtos');
                }}
                onExportReposicaoPDF={handleExportReposicaoPDF}
              />
            )}

            {route === 'movimentacoes' && (
              <MovimentacoesView
                db={db}
                filter={filters.movimentacoes}
                onFilterChange={(k, v) => updateFilter('movimentacoes', k, v)}
                onClearFilters={() => clearSectionFilter('movimentacoes')}
                onOpenNew={() => setActiveModal({ type: 'movimentacao' })}
                onOpenScanner={() => setActiveModal({ type: 'scanner' })}
                onEdit={(mov) => setActiveModal({ type: 'edit_movimentacao', mov })}
                onDelete={handleDeleteMovimentacao}
                onGeneratePDF={handleGeneratePDF}
                onExportCSV={handleExportMovimentacoesCSV}
              />
            )}

            {route === 'emprestimos' && (
              <EmprestimosView
                db={db}
                onCreate={handleCreateEmprestimo}
                onDevolver={handleDevolverEmprestimo}
                onDelete={handleDeleteEmprestimo}
                onNotify={notify}
              />
            )}

            {route === 'inventario' && (
              <InventarioView
                db={db}
                onApplyAdjustments={handleApplyInventario}
                onNotify={notify}
              />
            )}

            {route === 'produtos' && (
              <ProdutosView
                produtos={db.produtos}
                colaboradores={db.colaboradores}
                categorias={db.categorias}
                filter={filters.produtos}
                onFilterChange={(k, v) => updateFilter('produtos', k, v)}
                onClearFilters={() => clearSectionFilter('produtos')}
                onNew={() => setActiveModal({ type: 'produto', item: null })}
                onEdit={(item) => setActiveModal({ type: 'produto', item })}
                onDelete={handleDeleteProduto}
                onViewHistory={(nome) => jumpToMovimentacoesFilter('materialNome', nome)}
                onOpenCode={(item) =>
                  setActiveModal({ type: 'code_label', target: { kind: 'produto', item } })
                }
                onOpenScanner={() => setActiveModal({ type: 'scanner' })}
                onImport={() => jumpToImport('produtos')}
                onExportCSV={handleExportProdutosCSV}
                onExportGroupPDF={(group, colabId) =>
                  handleGenerateMaterialGroupPDF(group, colabId ? [colabId] : undefined)
                }
              />
            )}

            {route === 'colaboradores' && (
              <ColaboradoresView
                colaboradores={db.colaboradores}
                setores={db.setores}
                filter={filters.colaboradores}
                onFilterChange={(k, v) => updateFilter('colaboradores', k, v)}
                onClearFilters={() => clearSectionFilter('colaboradores')}
                onNew={() => setActiveModal({ type: 'colaborador', item: null })}
                onEdit={(item) => setActiveModal({ type: 'colaborador', item })}
                onDelete={handleDeleteColaborador}
                onLaunchMaterials={(colaboradorId) =>
                  setActiveModal({ type: 'movimentacao', colaboradorId, tipo: 'Saída' })
                }
                onViewHistory={(nome) => jumpToMovimentacoesFilter('colaboradorNome', nome)}
                onOpenCode={(item) =>
                  setActiveModal({ type: 'code_label', target: { kind: 'colaborador', item } })
                }
                onExportPDF={(list) => handleGenerateColaboradoresPDF(list, true)}
                onExportGroupPDF={(group, list) =>
                  handleGenerateMaterialGroupPDF(
                    group,
                    list.map((c) => c.id)
                  )
                }
                onExportCSV={handleExportColaboradoresCSV}
                onImport={() => jumpToImport('colaboradores')}
              />
            )}

            {route === 'fornecedores' && (
              <FornecedoresView
                fornecedores={db.fornecedores}
                categorias={db.categorias}
                filter={filters.fornecedores}
                onFilterChange={(k, v) => updateFilter('fornecedores', k, v)}
                onClearFilters={() => clearSectionFilter('fornecedores')}
                onNew={() => setActiveModal({ type: 'fornecedor', item: null })}
                onEdit={(item) => setActiveModal({ type: 'fornecedor', item })}
                onDelete={handleDeleteFornecedor}
                onViewHistory={(nome) => jumpToMovimentacoesFilter('fornecedorNome', nome)}
                onOpenCode={(item) =>
                  setActiveModal({ type: 'code_label', target: { kind: 'fornecedor', item } })
                }
                onImport={() => jumpToImport('fornecedores')}
              />
            )}

            {route === 'etiquetas' && <EtiquetasView db={db} onNotify={notify} />}

            {route === 'importacao' && (
              <ImportacaoView
                target={importTarget}
                db={db}
                onTargetChange={setImportTarget}
                onConfirmImport={handleConfirmImport}
                onConfirmBatchImport={handleConfirmBatchImport}
                onRestoreJsonDatabase={handleRestoreJsonDatabase}
                onNotify={notify}
              />
            )}

            {route === 'categorias' && (
              <CategoriasView
                categorias={db.categorias}
                setores={db.setores}
                onAddTag={handleAddTag}
                onRemoveTag={handleRemoveTag}
              />
            )}

            {route === 'configuracoes' && (
              <ConfiguracoesView
                empresa={db.empresa}
                auditLog={db.auditLog ?? []}
                onSaveEmpresa={handleSaveEmpresa}
                onExportFullPDF={() => handleGeneratePDF(db.movimentacoes)}
                onExportColaboradoresPDF={() =>
                  handleGenerateColaboradoresPDF(db.colaboradores, false)
                }
                onExportMaterialGroupPDF={(group) => handleGenerateMaterialGroupPDF(group)}
                onExportReposicaoPDF={handleExportReposicaoPDF}
                onExportProdutosCSV={() => handleExportProdutosCSV(db.produtos)}
                onExportMovimentacoesCSV={() =>
                  handleExportMovimentacoesCSV(db.movimentacoes)
                }
                onExportColaboradoresCSV={() =>
                  handleExportColaboradoresCSV(db.colaboradores)
                }
                onExportBackupJSON={handleExportBackupJSON}
                onImportBackupJSON={handleImportBackupJSON}
                onRequestReset={handleRequestReset}
              />
            )}
          </div>
        </main>
      </div>

      {/* Modals */}
      {activeModal?.type === 'produto' && (
        <ProdutoModal
          initial={activeModal.item}
          presetCode={activeModal.presetCode}
          presetName={activeModal.presetName}
          presetLookupSource={activeModal.presetLookupSource}
          presetCategoria={activeModal.presetCategoria}
          existingProdutos={db.produtos}
          categorias={db.categorias}
          onSave={handleSaveProduto}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal?.type === 'colaborador' && (
        <ColaboradorModal
          initial={activeModal.item}
          existingColaboradores={db.colaboradores}
          setores={db.setores}
          onSave={handleSaveColaborador}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal?.type === 'fornecedor' && (
        <FornecedorModal
          initial={activeModal.item}
          categorias={db.categorias}
          onSave={handleSaveFornecedor}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal?.type === 'movimentacao' && (
        <MovimentacaoModal
          db={db}
          produtos={db.produtos}
          colaboradores={db.colaboradores}
          fornecedores={db.fornecedores}
          initialColaboradorId={activeModal.colaboradorId}
          initialProdutoId={activeModal.produtoId}
          initialTipo={activeModal.tipo}
          onSubmit={handleBatchMovimentacao}
          onExportCategoryPDF={(group, colabId, movIds) =>
            handleGenerateMaterialGroupPDF(group, [colabId], movIds)
          }
          onExportComprovantePDF={(movs, colabId) => {
            const colab = db.colaboradores.find((c) => c.id === colabId) ?? null;
            if (!movs.length) {
              notify('Nenhuma movimentação encontrada para gerar o PDF.', 'error');
              return;
            }
            generateMovimentacoesPDF({ list: movs, db, forcedColab: colab });
            notify('Comprovante PDF por categoria com assinatura gerado.', 'info');
          }}
          onNotify={notify}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal?.type === 'edit_movimentacao' && (
        <EditMovimentacaoModal
          mov={activeModal.mov}
          produto={db.produtos.find((p) => p.id === activeModal.mov.produtoId)}
          colaboradores={db.colaboradores}
          fornecedores={db.fornecedores}
          onSave={handleUpdateMovimentacao}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal?.type === 'code_label' && (
        <CodeLabelModal
          target={activeModal.target}
          empresa={db.empresa}
          onNotify={notify}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal?.type === 'scanner' && (
        <ScannerModal
          db={db}
          onQuickMovimentacao={(preset) =>
            setActiveModal({ type: 'movimentacao', ...preset })
          }
          onEditProduto={(item) => setActiveModal({ type: 'produto', item })}
          onEditFornecedor={(item) => setActiveModal({ type: 'fornecedor', item })}
          onOpenProdutoLabel={(item) =>
            setActiveModal({ type: 'code_label', target: { kind: 'produto', item } })
          }
          onOpenColaboradorLabel={(item) =>
            setActiveModal({ type: 'code_label', target: { kind: 'colaborador', item } })
          }
          onViewHistory={jumpToMovimentacoesFilter}
          onCreateProdutoWithCode={(payload) =>
            setActiveModal({
              type: 'produto',
              item: null,
              presetCode: payload.code,
              presetName: payload.nome,
              presetLookupSource: payload.sourceLabel,
              presetCategoria: payload.categoriaSugerida,
            })
          }
          onClose={() => setActiveModal(null)}
        />
      )}

      <ConfirmDialog
        open={confirmState !== null}
        title={confirmState?.title ?? ''}
        message={confirmState?.message ?? ''}
        confirmLabel={confirmState?.confirmLabel}
        variant={confirmState?.variant}
        onConfirm={() => confirmState?.onConfirm()}
        onCancel={() => setConfirmState(null)}
      />

      <OfflineIndicator />
      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
