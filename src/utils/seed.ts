import type { AllFilters, WarehouseDB } from '../types/warehouse';

function daysAgoDate(nowMs: number, days: number): string {
  const d = new Date(nowMs - 86400000 * days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function daysAheadDate(nowMs: number, days: number): string {
  const d = new Date(nowMs + 86400000 * days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function createDefaultDB(nowMs: number = Date.now()): WarehouseDB {
  return {
    produtos: [
      {
        id: 'P001',
        sku: 'EPI-001',
        codigoBarras: '7891000001011',
        nome: 'Luva de Proteção Nitrílica',
        categoria: 'EPIs',
        unidade: 'PAR',
        estoque: 45,
        minimo: 20,
        preco: 14.9,
        local: 'A1-P02',
        lote: 'LT-2026-04',
        validade: daysAheadDate(nowMs, 180),
        ca: '35842',
        validadeCa: daysAheadDate(nowMs, 320),
        dataCadastro: daysAgoDate(nowMs, 95),
      },
      {
        id: 'P002',
        sku: 'FER-012',
        codigoBarras: '7891000001028',
        nome: 'Disco de Corte 4.1/2" Aço',
        categoria: 'Ferramentas',
        unidade: 'UN',
        estoque: 12,
        minimo: 15,
        preco: 8.5,
        local: 'B2-P01',
        lote: 'DC-8841',
        validade: daysAheadDate(nowMs, 18),
        dataCadastro: daysAgoDate(nowMs, 72),
      },
      {
        id: 'P003',
        sku: 'EL-044',
        codigoBarras: '7891000001035',
        nome: 'Cabo Flexível 2,5mm Preto (Rolo 100m)',
        categoria: 'Elétrica',
        unidade: 'RL',
        estoque: 6,
        minimo: 4,
        preco: 189.0,
        local: 'C1-P04',
        lote: 'EL-902',
        validade: '',
        dataCadastro: daysAgoDate(nowMs, 60),
      },
      {
        id: 'P004',
        sku: 'EPI-018',
        codigoBarras: '7891000001042',
        nome: 'Capacete de Segurança Aba Frontal Branco',
        categoria: 'EPIs',
        unidade: 'UN',
        estoque: 8,
        minimo: 10,
        preco: 32.0,
        local: 'A1-P05',
        lote: 'CP-119',
        validade: daysAheadDate(nowMs, 365),
        ca: '31469',
        validadeCa: daysAheadDate(nowMs, 410),
        dataCadastro: daysAgoDate(nowMs, 48),
      },
      {
        id: 'P005',
        sku: 'ESC-009',
        codigoBarras: '7891000001059',
        nome: 'Papel Sulfite A4 75g (Caixa 10 Resmas)',
        categoria: 'Escritório',
        unidade: 'CX',
        estoque: 9,
        minimo: 5,
        preco: 245.0,
        local: 'D3-P01',
        lote: '',
        validade: '',
        dataCadastro: daysAgoDate(nowMs, 30),
      },
      {
        id: 'P006',
        sku: 'FER-031',
        codigoBarras: '7891000001066',
        nome: 'Furadeira de Impacto Industrial 750W',
        categoria: 'Ferramentas',
        unidade: 'UN',
        estoque: 4,
        minimo: 2,
        preco: 489.0,
        local: 'B1-P01',
        lote: 'PAT-2026',
        validade: '',
        dataCadastro: daysAgoDate(nowMs, 110),
      },
    ],
    colaboradores: [
      {
        id: 'C001',
        matricula: '1042',
        nome: 'Carlos Eduardo Silva',
        setor: 'Manutenção',
        cargo: 'Técnico Mecânico',
        contato: '(11) 98812-3344',
        status: 'Ativo',
        dataCadastro: daysAgoDate(nowMs, 180),
      },
      {
        id: 'C002',
        matricula: '1089',
        nome: 'Mariana Souza Lima',
        setor: 'Produção',
        cargo: 'Supervisora',
        contato: '(11) 97745-1122',
        status: 'Ativo',
        dataCadastro: daysAgoDate(nowMs, 120),
      },
      {
        id: 'C003',
        matricula: '1105',
        nome: 'Roberto Almeida',
        setor: 'Logística',
        cargo: 'Almoxarife',
        contato: '(11) 96633-8899',
        status: 'Ativo',
        dataCadastro: daysAgoDate(nowMs, 240),
      },
    ],
    fornecedores: [
      {
        id: 'F001',
        cnpj: '12.345.678/0001-90',
        nome: 'Segurança Total EPIs Ltda',
        categoria: 'EPIs',
        contato: 'Marcos Paulo',
        telefone: '(11) 3344-5566',
        email: 'vendas@segurancatotal.com.br',
        dataCadastro: daysAgoDate(nowMs, 210),
      },
      {
        id: 'F002',
        cnpj: '98.765.432/0001-10',
        nome: 'Ferragens & Cia Distribuidora',
        categoria: 'Ferramentas',
        contato: 'Ana Clara',
        telefone: '(11) 4455-6677',
        email: 'contato@ferragenscia.com.br',
        dataCadastro: daysAgoDate(nowMs, 165),
      },
      {
        id: 'F003',
        cnpj: '33.210.987/0001-45',
        nome: 'EletroSul Condutores S.A.',
        categoria: 'Elétrica',
        contato: 'Rafael Costa',
        telefone: '(11) 3560-2210',
        email: 'comercial@eletrosul.com.br',
        dataCadastro: daysAgoDate(nowMs, 90),
      },
    ],
    movimentacoes: [
      {
        id: 'M001',
        data: new Date(nowMs - 86400000 * 2).toISOString(),
        tipo: 'Entrada',
        produtoId: 'P001',
        quantidade: 50,
        colaboradorId: 'C003',
        fornecedorId: 'F001',
        obs: 'NF 45920 - Compra mensal',
      },
      {
        id: 'M002',
        data: new Date(nowMs - 86400000).toISOString(),
        tipo: 'Saída',
        produtoId: 'P001',
        quantidade: 5,
        colaboradorId: 'C001',
        fornecedorId: '',
        obs: 'Troca de EPIs equipe turno A',
      },
      {
        id: 'M003',
        data: new Date(nowMs - 43200000).toISOString(),
        tipo: 'Saída',
        produtoId: 'P002',
        quantidade: 3,
        colaboradorId: 'C002',
        fornecedorId: '',
        obs: 'OS #882 - Corte de estrutura',
      },
      {
        id: 'M004',
        data: new Date(nowMs - 14400000).toISOString(),
        tipo: 'Entrada',
        produtoId: 'P003',
        quantidade: 4,
        colaboradorId: 'C003',
        fornecedorId: 'F003',
        obs: 'NF 19204 - Reposição elétrica',
      },
    ],
    emprestimos: [
      {
        id: 'EMP001',
        produtoId: 'P006',
        colaboradorId: 'C001',
        quantidade: 1,
        dataRetirada: daysAgoDate(nowMs, 4),
        dataPrevisao: daysAgoDate(nowMs, 1),
        status: 'Em aberto',
        baixarEstoque: true,
        obs: 'OS #905 - Instalação de suporte na linha 2',
      },
      {
        id: 'EMP002',
        produtoId: 'P004',
        colaboradorId: 'C002',
        quantidade: 2,
        dataRetirada: daysAgoDate(nowMs, 7),
        dataPrevisao: daysAgoDate(nowMs, 5),
        dataDevolucao: daysAgoDate(nowMs, 5),
        status: 'Devolvido',
        baixarEstoque: true,
        obs: 'Visita técnica externa',
        condicaoDevolucao: 'Devolvidos intactos e higienizados',
      },
    ],
    inventarios: [],
    auditLog: [
      {
        id: 'AUD001',
        data: new Date(nowMs - 14400000).toISOString(),
        acao: 'Entrada registrada',
        entidade: 'Movimentação',
        detalhe: 'Entrada de 4 RL de Cabo Flexível 2,5mm Preto (NF 19204)',
      },
    ],
    categorias: ['EPIs', 'EPCs', 'Ferramentas', 'Elétrica', 'Hidráulica', 'Escritório', 'Limpeza'],
    setores: ['Manutenção', 'Produção', 'Logística', 'Administrativo', 'TI', 'Qualidade'],
    empresa: {
      nome: '',
      cnpj: '',
    },
  };
}

export function createEmptyDB(): WarehouseDB {
  return {
    produtos: [],
    colaboradores: [],
    fornecedores: [],
    movimentacoes: [],
    emprestimos: [],
    inventarios: [],
    auditLog: [],
    categorias: ['Geral', 'EPIs', 'EPCs', 'Ferramentas', 'Escritório'],
    setores: ['Administrativo', 'Operacional', 'Logística'],
    empresa: {
      nome: '',
      cnpj: '',
    },
  };
}

export function createInitialFilters(): AllFilters {
  return {
    produtos: { query: '', categoria: '', estoque: '' },
    colaboradores: { query: '', setor: '', status: '' },
    fornecedores: { query: '', categoria: '' },
    movimentacoes: {
      query: '',
      tipo: '',
      materialNome: '',
      colaboradorNome: '',
      fornecedorNome: '',
      dataInicio: '',
      dataFim: '',
    },
  };
}

export const UNIDADES_MEDIDA = ['UN', 'PC', 'CX', 'PAR', 'KG', 'LT', 'MT', 'RL'] as const;
