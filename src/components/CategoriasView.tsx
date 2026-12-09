import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { FormEvent } from 'react';

interface CategoriasViewProps {
  categorias: string[];
  setores: string[];
  onAddTag: (key: 'categorias' | 'setores', value: string) => void;
  onRemoveTag: (key: 'categorias' | 'setores', index: number) => void;
}

export function CategoriasView({
  categorias,
  setores,
  onAddTag,
  onRemoveTag,
}: CategoriasViewProps) {
  const [novaCategoria, setNovaCategoria] = useState('');
  const [novoSetor, setNovoSetor] = useState('');

  const handleAddCat = (e: FormEvent) => {
    e.preventDefault();
    const val = novaCategoria.trim();
    if (!val) return;
    onAddTag('categorias', val);
    setNovaCategoria('');
  };

  const handleAddSetor = (e: FormEvent) => {
    e.preventDefault();
    const val = novoSetor.trim();
    if (!val) return;
    onAddTag('setores', val);
    setNovoSetor('');
  };

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200">
          <h2 className="font-display font-semibold text-base text-slate-900">
            Categorias de materiais
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Usadas para classificar materiais e fornecedores
          </p>
          <form onSubmit={handleAddCat} className="flex gap-2 mt-4">
            <input
              type="text"
              required
              aria-label="Nome da nova categoria"
              value={novaCategoria}
              onChange={(e) => setNovaCategoria(e.target.value)}
              placeholder="Nova categoria..."
              className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Adicionar
            </button>
          </form>
        </div>

        <ul className="divide-y divide-slate-100">
          {categorias.map((cat, idx) => (
            <li
              key={cat}
              className="px-5 py-3 flex items-center justify-between text-sm text-slate-800 hover:bg-slate-50/70"
            >
              <span>{cat}</span>
              <button
                type="button"
                onClick={() => onRemoveTag('categorias', idx)}
                aria-label={`Remover categoria ${cat}`}
                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </li>
          ))}
        </ul>
      </section>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="p-5 border-b border-slate-200">
          <h2 className="font-display font-semibold text-base text-slate-900">
            Setores e centros de custo
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Vinculados aos colaboradores e relatórios de retirada
          </p>
          <form onSubmit={handleAddSetor} className="flex gap-2 mt-4">
            <input
              type="text"
              required
              aria-label="Nome do novo setor"
              value={novoSetor}
              onChange={(e) => setNovoSetor(e.target.value)}
              placeholder="Novo setor..."
              className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              Adicionar
            </button>
          </form>
        </div>

        <ul className="divide-y divide-slate-100">
          {setores.map((set, idx) => (
            <li
              key={set}
              className="px-5 py-3 flex items-center justify-between text-sm text-slate-800 hover:bg-slate-50/70"
            >
              <span>{set}</span>
              <button
                type="button"
                onClick={() => onRemoveTag('setores', idx)}
                aria-label={`Remover setor ${set}`}
                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
