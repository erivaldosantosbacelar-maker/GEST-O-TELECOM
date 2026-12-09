import type { WarehouseDB } from '../types/warehouse';
import { createDefaultDB } from './seed';

const DB_KEY = 'R2T_ALMOXARIFADO_DB_V1';

function todayDateStr(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function hydrateWarehouseDB(parsed: Partial<WarehouseDB>): WarehouseDB {
  const fallbackDate = todayDateStr();
  return {
    produtos: (Array.isArray(parsed.produtos) ? parsed.produtos : []).map((p) => ({
      ...p,
      codigoBarras: p.codigoBarras ?? '',
      lote: p.lote ?? '',
      validade: p.validade ?? '',
      dataCadastro: p.dataCadastro || fallbackDate,
    })),
    colaboradores: (Array.isArray(parsed.colaboradores) ? parsed.colaboradores : []).map((c) => ({
      ...c,
      dataCadastro: c.dataCadastro || fallbackDate,
    })),
    fornecedores: (Array.isArray(parsed.fornecedores) ? parsed.fornecedores : []).map((f) => ({
      ...f,
      dataCadastro: f.dataCadastro || fallbackDate,
    })),
    movimentacoes: Array.isArray(parsed.movimentacoes) ? parsed.movimentacoes : [],
    emprestimos: Array.isArray(parsed.emprestimos) ? parsed.emprestimos : [],
    inventarios: Array.isArray(parsed.inventarios) ? parsed.inventarios : [],
    auditLog: Array.isArray(parsed.auditLog) ? parsed.auditLog : [],
    categorias:
      Array.isArray(parsed.categorias) && parsed.categorias.length > 0
        ? parsed.categorias
        : ['Geral', 'EPIs', 'Ferramentas', 'Escritório'],
    setores:
      Array.isArray(parsed.setores) && parsed.setores.length > 0
        ? parsed.setores
        : ['Manutenção', 'Produção', 'Logística', 'Administrativo'],
    empresa: {
      nome: parsed.empresa?.nome ?? '',
      cnpj: parsed.empresa?.cnpj ?? '',
    },
  };
}

export function loadWarehouseDB(): WarehouseDB {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (!raw) {
      const seed = createDefaultDB();
      localStorage.setItem(DB_KEY, JSON.stringify(seed));
      return seed;
    }
    const parsed = JSON.parse(raw) as Partial<WarehouseDB>;
    if (!Array.isArray(parsed.produtos) || !Array.isArray(parsed.colaboradores)) {
      const seed = createDefaultDB();
      localStorage.setItem(DB_KEY, JSON.stringify(seed));
      return seed;
    }
    return hydrateWarehouseDB(parsed);
  } catch {
    return createDefaultDB();
  }
}

export function saveWarehouseDB(db: WarehouseDB): void {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch {
    // Ignore storage quota errors gracefully
  }
}
