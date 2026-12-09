import {
  ArrowLeftRight,
  ClipboardCheck,
  Database,
  HandHelping,
  LayoutDashboard,
  Package,
  QrCode,
  Tags,
  Truck,
  UploadCloud,
  Users,
  X,
} from 'lucide-react';
import type { ComponentType } from 'react';
import type { RouteId } from '../types/warehouse';
import { PWAInstallButton } from './PWAInstallModal';

interface SidebarProps {
  currentRoute: RouteId;
  onNavigate: (route: RouteId) => void;
  isOpen: boolean;
  onClose: () => void;
  alertCount: number;
  overdueLoansCount: number;
}

interface NavItem {
  id: RouteId;
  label: string;
  icon: ComponentType<{ className?: string }>;
  group: 'OPERAÇÃO' | 'CADASTROS' | 'FERRAMENTAS';
}

const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'DASHBOARD', icon: LayoutDashboard, group: 'OPERAÇÃO' },
  { id: 'movimentacoes', label: 'MOVIMENTAÇÕES', icon: ArrowLeftRight, group: 'OPERAÇÃO' },
  { id: 'emprestimos', label: 'EMPRÉSTIMOS', icon: HandHelping, group: 'OPERAÇÃO' },
  { id: 'inventario', label: 'INVENTÁRIO', icon: ClipboardCheck, group: 'OPERAÇÃO' },
  { id: 'produtos', label: 'MATERIAIS & ESTOQUE', icon: Package, group: 'CADASTROS' },
  { id: 'colaboradores', label: 'COLABORADORES', icon: Users, group: 'CADASTROS' },
  { id: 'fornecedores', label: 'FORNECEDORES', icon: Truck, group: 'CADASTROS' },
  { id: 'etiquetas', label: 'ETIQUETAS & CÓDIGOS', icon: QrCode, group: 'FERRAMENTAS' },
  { id: 'importacao', label: 'IMPORTAR PLANILHA', icon: UploadCloud, group: 'FERRAMENTAS' },
  { id: 'categorias', label: 'CATEGORIAS & SETORES', icon: Tags, group: 'FERRAMENTAS' },
  { id: 'configuracoes', label: 'RELATÓRIOS & BACKUP', icon: Database, group: 'FERRAMENTAS' },
];

const GROUPS: Array<NavItem['group']> = ['OPERAÇÃO', 'CADASTROS', 'FERRAMENTAS'];

export function Sidebar({
  currentRoute,
  onNavigate,
  isOpen,
  onClose,
  alertCount,
  overdueLoansCount,
}: SidebarProps) {
  return (
    <>
      {isOpen && (
        <div
          onClick={onClose}
          aria-hidden="true"
          className="fixed inset-0 bg-slate-950/50 z-30 lg:hidden transition-opacity"
        />
      )}

      <aside
        aria-label="Menu lateral móvel"
        className={`lg:hidden fixed inset-y-0 left-0 z-40 w-64 bg-slate-900 text-slate-300 flex flex-col shrink-0 transition-transform duration-200 ease-out ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 flex items-center justify-between px-5 border-b border-slate-800/90">
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="flex items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-md"
          >
            <div
              aria-hidden="true"
              className="w-9 h-9 bg-[#6b1024] rounded-lg flex items-center justify-center text-white font-display font-extrabold text-xs tracking-tight shrink-0"
            >
              R2T
            </div>
            <div className="min-w-0">
              <span className="block text-white font-display font-bold text-base leading-tight tracking-tight whitespace-nowrap">
                R2T ALMOX.FSA
              </span>
              <span className="block text-xs text-slate-400 leading-tight whitespace-nowrap">
                Gestão de Estoque
              </span>
            </div>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar menu lateral"
            className="lg:hidden p-2 text-slate-400 hover:text-white rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-5 overflow-y-auto space-y-5">
          {GROUPS.map((group) => {
            const items = NAV_ITEMS.filter((i) => i.group === group);
            return (
              <div key={group}>
                <p className="px-3 text-[11px] font-semibold tracking-wider text-slate-500 mb-1.5">
                  {group}
                </p>
                <div className="space-y-0.5">
                  {items.map((item) => {
                    const Icon = item.icon;
                    const active = currentRoute === item.id;
                    const badgeCount =
                      item.id === 'produtos'
                        ? alertCount
                        : item.id === 'emprestimos'
                          ? overdueLoansCount
                          : 0;
                    const badgeTitle =
                      item.id === 'produtos'
                        ? `${alertCount} itens em estoque crítico`
                        : `${overdueLoansCount} empréstimos em atraso`;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => onNavigate(item.id)}
                        aria-current={active ? 'page' : undefined}
                        className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold tracking-wide transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 ${
                          active
                            ? 'bg-[#6b1024] text-white'
                            : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              active ? 'text-white' : 'text-slate-400'
                            }`}
                          />
                          <span className="truncate">{item.label}</span>
                        </span>
                        {badgeCount > 0 && (
                          <span
                            className={`font-mono text-xs tabular-nums shrink-0 ${
                              active ? 'text-blue-100' : 'text-rose-400'
                            }`}
                            title={badgeTitle}
                          >
                            {badgeCount}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        <div className="px-4 py-4 border-t border-slate-800/90 space-y-3 text-xs text-slate-500">
          <PWAInstallButton variant="sidebar" />
          <div className="px-1">
            <p className="text-slate-400 font-medium">R2T ALMOX.FSA · Estoque</p>
            <p className="mt-0.5">Dados salvos no navegador</p>
          </div>
        </div>
      </aside>
    </>
  );
}
