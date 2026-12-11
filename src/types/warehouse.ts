export type RouteId =
  | 'dashboard'
  | 'movimentacoes'
  | 'emprestimos'
  | 'inventario'
  | 'produtos'
  | 'colaboradores'
  | 'fornecedores'
  | 'etiquetas'
  | 'importacao'
  | 'categorias'
  | 'configuracoes';

export type UnidadeMedida = 'UN' | 'PC' | 'CX' | 'PAR' | 'KG' | 'LT' | 'MT' | 'RL';

export type ColaboradorStatus = 'Ativo' | 'Inativo';

export type TipoMovimentacao = 'Entrada' | 'Saída';

export type ImportTarget = 'produtos' | 'colaboradores' | 'fornecedores' | 'movimentacoes';

export type EmprestimoStatus = 'Em aberto' | 'Devolvido';

export type MaterialReportGroup = 'epi' | 'epc' | 'ferramental';

export interface Produto {
  id: string;
  sku: string;
  codigoBarras?: string;
  nome: string;
  categoria: string;
  unidade: string;
  estoque: number;
  minimo: number;
  preco: number;
  local: string;
  lote?: string;
  validade?: string;
  ca?: string;
  validadeCa?: string;
  dataCadastro?: string;
}

export interface Colaborador {
  id: string;
  matricula: string;
  nome: string;
  setor: string;
  cargo: string;
  contato: string;
  status: ColaboradorStatus;
  dataCadastro?: string;
  numBotina?: string;
  numCalca?: string;
  numCamisa?: string;
  dataDemissao?: string;
}

export interface Fornecedor {
  id: string;
  cnpj: string;
  nome: string;
  categoria: string;
  contato: string;
  telefone: string;
  email: string;
  site?: string;
  dataCadastro?: string;
}

export interface Movimentacao {
  id: string;
  data: string;
  tipo: TipoMovimentacao;
  produtoId: string;
  quantidade: number;
  colaboradorId: string;
  fornecedorId: string;
  obs: string;
  motivo?: string;
}

export interface Emprestimo {
  id: string;
  produtoId: string;
  colaboradorId: string;
  quantidade: number;
  dataRetirada: string;
  dataPrevisao: string;
  dataDevolucao?: string;
  status: EmprestimoStatus;
  baixarEstoque: boolean;
  obs: string;
  condicaoDevolucao?: string;
}

export interface InventarioRegistro {
  id: string;
  data: string;
  responsavel: string;
  totalItens: number;
  divergencias: number;
  impactoValor: number;
  obs: string;
}

export interface AuditEntry {
  id: string;
  data: string;
  acao: string;
  entidade: 'Material' | 'Colaborador' | 'Fornecedor' | 'Movimentação' | 'Empréstimo' | 'Inventário' | 'Sistema';
  detalhe: string;
}

export interface EmpresaConfig {
  nome: string;
  cnpj: string;
}

export interface WarehouseDB {
  produtos: Produto[];
  colaboradores: Colaborador[];
  fornecedores: Fornecedor[];
  movimentacoes: Movimentacao[];
  emprestimos: Emprestimo[];
  inventarios: InventarioRegistro[];
  auditLog: AuditEntry[];
  categorias: string[];
  setores: string[];
  empresa: EmpresaConfig;
}

export interface ProdutosFilter {
  query: string;
  categoria: string;
  estoque: '' | 'critico' | 'normal' | 'vencendo';
}

export interface ColaboradoresFilter {
  query: string;
  setor: string;
  status: '' | ColaboradorStatus;
}

export interface FornecedoresFilter {
  query: string;
  categoria: string;
}

export interface MovimentacoesFilter {
  query: string;
  tipo: '' | TipoMovimentacao;
  materialNome: string;
  colaboradorNome: string;
  fornecedorNome: string;
  dataInicio: string;
  dataFim: string;
}

export interface AllFilters {
  produtos: ProdutosFilter;
  colaboradores: ColaboradoresFilter;
  fornecedores: FornecedoresFilter;
  movimentacoes: MovimentacoesFilter;
}

export interface CartItem {
  produtoId: string;
  quantidade: number;
  ca?: string;
  validadeCa?: string;
  categoria?: string;
  motivo?: string;
}

export interface ToastMessage {
  id: string;
  text: string;
  type: 'success' | 'error' | 'info';
}

export type ScanMatch =
  | { kind: 'produto'; item: Produto; raw: string }
  | { kind: 'colaborador'; item: Colaborador; raw: string }
  | { kind: 'fornecedor'; item: Fornecedor; raw: string }
  | { kind: 'not_found'; raw: string; normalizedCode: string };

export type NewProdutoRow = Omit<Produto, 'id'> & { id?: string };
export type NewColaboradorRow = Omit<Colaborador, 'id'> & { id?: string };
export type NewFornecedorRow = Omit<Fornecedor, 'id'> & { id?: string };
export interface NewMovimentacaoImportRow {
  id?: string;
  data: string;
  tipo: TipoMovimentacao;
  produtoId?: string;
  produtoSku?: string;
  produtoEan?: string;
  produtoNome?: string;
  quantidade: number;
  colaboradorId?: string;
  colaboradorMatricula?: string;
  colaboradorNome?: string;
  fornecedorId?: string;
  fornecedorCnpj?: string;
  fornecedorNome?: string;
  motivo?: string;
  ca?: string;
  validadeCa?: string;
  obs: string;
}
export type ImportedRow =
  | NewProdutoRow
  | NewColaboradorRow
  | NewFornecedorRow
  | NewMovimentacaoImportRow;
