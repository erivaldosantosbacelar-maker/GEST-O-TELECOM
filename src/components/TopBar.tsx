import {
  ChevronDown,
  ClipboardCheck,
  Database,
  HandHelping,
  Menu,
  QrCode,
  Tags,
  Truck,
  UploadCloud,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { ComponentType } from 'react';
import type { RouteId } from '../types/warehouse';
import { PWAInstallButton } from './PWAInstallModal';

interface TopBarProps {
  currentRoute: RouteId;
  onNavigate: (route: RouteId) => void;
  onOpenMobileMenu: () => void;
  alertCount: number;
  overdueLoansCount: number;
}

interface TopNavItem {
  id: RouteId;
  label: string;
  xlOnly?: boolean;
}

const PRIMARY_ITEMS: TopNavItem[] = [
  { id: 'dashboard', label: 'DASHBOARD' },
  { id: 'movimentacoes', label: 'MOVIMENTAÇÕES' },
  { id: 'emprestimos', label: 'EMPRÉSTIMOS', xlOnly: true },
  { id: 'inventario', label: 'INVENTÁRIO', xlOnly: true },
  { id: 'produtos', label: 'MATERIAIS' },
  { id: 'colaboradores', label: 'COLABORADORES' },
  { id: 'fornecedores', label: 'FORNECEDORES', xlOnly: true },
];

const TOOLS_ITEMS: Array<{
  id: RouteId;
  label: string;
  icon: ComponentType<{ className?: string }>;
  belowXlOnly?: boolean;
}> = [
  { id: 'emprestimos', label: 'EMPRÉSTIMOS', icon: HandHelping, belowXlOnly: true },
  { id: 'inventario', label: 'INVENTÁRIO', icon: ClipboardCheck, belowXlOnly: true },
  { id: 'fornecedores', label: 'FORNECEDORES', icon: Truck, belowXlOnly: true },
  { id: 'etiquetas', label: 'ETIQUETAS & CÓDIGOS', icon: QrCode },
  { id: 'importacao', label: 'IMPORTAR PLANILHA', icon: UploadCloud },
  { id: 'categorias', label: 'CATEGORIAS & SETORES', icon: Tags },
  { id: 'configuracoes', label: 'RELATÓRIOS & BACKUP', icon: Database },
];

const TOOL_ROUTES: RouteId[] = ['etiquetas', 'importacao', 'categorias', 'configuracoes'];

export function TopBar({
  currentRoute,
  onNavigate,
  onOpenMobileMenu,
  alertCount,
  overdueLoansCount,
}: TopBarProps) {
  const [toolsOpen, setToolsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setToolsOpen(false);
  }, [currentRoute]);

  useEffect(() => {
    if (!toolsOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setToolsOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setToolsOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, [toolsOpen]);

  const toolsActive = TOOL_ROUTES.includes(currentRoute);

  const navigateAndClose = (route: RouteId) => {
    setToolsOpen(false);
    onNavigate(route);
  };

  return (
    <header className="h-16 bg-white border-b border-rose-950/20 px-4 sm:px-6 flex items-center justify-between gap-2 xl:gap-4 shrink-0 relative z-30">
      {/* Zone 1: Brand + Mobile Drawer Trigger */}
      <div className="flex items-center gap-2.5 shrink-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Abrir menu"
          className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100"
        >
          <Menu className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => navigateAndClose('dashboard')}
          className="flex items-center gap-2 text-left whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6b1024] rounded-lg"
        >
          <span
            aria-hidden="true"
            className="w-8 h-8 bg-[#6b1024] rounded-lg flex items-center justify-center text-white font-display font-extrabold text-[11px] tracking-tight shrink-0"
          >
            R2T
          </span>
          <span className="font-display font-bold text-[15px] sm:text-base text-slate-900 tracking-tight whitespace-nowrap">
            R2T ALMOX.FSA
          </span>
        </button>
      </div>

      {/* Zone 2: Horizontal Top Menu Bar (Desktop lg+) */}
      <nav
        aria-label="Navegação principal"
        className="hidden lg:flex items-center gap-0.5 xl:gap-1 shrink-0"
      >
        {PRIMARY_ITEMS.map((item) => {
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
              onClick={() => navigateAndClose(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`${
                item.xlOnly ? 'hidden xl:inline-flex' : 'inline-flex'
              } items-center gap-1.5 px-2.5 xl:px-3 py-1.5 rounded-lg text-xs xl:text-[13px] font-semibold tracking-wide transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6b1024] ${
                active
                  ? 'bg-[#6b1024] text-white'
                  : 'text-slate-600 hover:text-[#6b1024] hover:bg-rose-50'
              }`}
            >
              <span>{item.label}</span>
              {badgeCount > 0 && (
                <span
                  title={badgeTitle}
                  className={`font-mono text-xs tabular-nums ${
                    active ? 'text-rose-200' : 'text-rose-600 font-semibold'
                  }`}
                >
                  {badgeCount}
                </span>
              )}
            </button>
          );
        })}

        {/* Ferramentas Dropdown */}
        <div ref={dropdownRef} className="relative shrink-0">
          <button
            type="button"
            onClick={() => setToolsOpen((prev) => !prev)}
            aria-expanded={toolsOpen}
            aria-haspopup="menu"
            className={`inline-flex items-center gap-1 px-2.5 xl:px-3 py-1.5 rounded-lg text-xs xl:text-[13px] font-semibold tracking-wide transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#6b1024] ${
              toolsActive
                ? 'bg-[#6b1024] text-white'
                : 'text-slate-600 hover:text-[#6b1024] hover:bg-rose-50'
            }`}
          >
            <span>FERRAMENTAS</span>
            <ChevronDown
              className={`w-3.5 h-3.5 transition-transform ${
                toolsOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {toolsOpen && (
            <div
              role="menu"
              className="absolute right-0 mt-2 w-64 bg-white border border-slate-200 rounded-xl shadow-xl p-1.5 z-50"
            >
              {TOOLS_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = currentRoute === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="menuitem"
                    onClick={() => navigateAndClose(item.id)}
                    className={`${
                      item.belowXlOnly ? 'flex xl:hidden' : 'flex'
                    } w-full items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-semibold tracking-wide transition-colors text-left ${
                      active
                        ? 'bg-[#6b1024] text-white'
                        : 'text-slate-700 hover:bg-rose-50 hover:text-[#6b1024]'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-white' : 'text-slate-400'
                      }`}
                    />
                    <span>{item.label}</span>
                  </button>
                );
              })}

              <div className="my-1 border-t border-slate-100" />
              <PWAInstallButton variant="menu-item" />
            </div>
          )}
        </div>
      </nav>
    </header>
  );
}
