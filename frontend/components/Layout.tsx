import React, { ReactNode } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import {
  LayoutDashboard, Package, Bell, TrendingUp, AlertTriangle, BarChart2, Menu, X,
  Upload, Globe
} from 'lucide-react';
import { useStore } from '../lib/store';
import clsx from 'clsx';

const NAV_ITEMS = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/skus', label: 'SKUs', icon: Package },
  { href: '/alerts', label: 'Alertas', icon: Bell },
  { href: '/analysis/risks', label: 'SKUs en Riesgo', icon: AlertTriangle },
  { href: '/analysis/trends', label: 'Tendencias', icon: TrendingUp },
  { href: '/upload', label: 'Cargar Datos', icon: Upload },
  { href: '/scraper', label: 'Scraper', icon: Globe },
];

interface LayoutProps {
  children: ReactNode;
  title?: string;
}

/** Main application layout with sidebar navigation */
export default function Layout({ children, title = 'Pricing Platform' }: LayoutProps) {
  const router = useRouter();
  const { sidebarOpen, toggleSidebar } = useStore();

  return (
    <div className="min-h-screen bg-gray-950 flex">
      {/* Sidebar */}
      <aside
        className={clsx(
          'fixed inset-y-0 left-0 z-50 bg-gray-900 border-r border-gray-800 transition-all duration-300 flex flex-col',
          sidebarOpen ? 'w-64' : 'w-16'
        )}
      >
        {/* Logo */}
        <div className="h-16 flex items-center px-4 border-b border-gray-800">
          <BarChart2 className="w-7 h-7 text-blue-500 flex-shrink-0" />
          {sidebarOpen && (
            <span className="ml-3 font-bold text-white text-sm tracking-wide">
              Pricing Platform
            </span>
          )}
        </div>

        {/* Navigation */}
        <nav className="flex-1 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const isActive = router.pathname === href;
            return (
              <Link
                key={href}
                href={href}
                className={clsx(
                  'flex items-center gap-3 px-4 py-2.5 mx-2 rounded-lg transition-colors text-sm font-medium',
                  isActive
                    ? 'bg-blue-600/20 text-blue-400 border border-blue-600/30'
                    : 'text-gray-400 hover:text-white hover:bg-gray-800'
                )}
              >
                <Icon className="w-5 h-5 flex-shrink-0" />
                {sidebarOpen && <span>{label}</span>}
              </Link>
            );
          })}
        </nav>

        {/* Toggle button */}
        <button
          onClick={toggleSidebar}
          className="p-4 border-t border-gray-800 text-gray-400 hover:text-white transition-colors"
        >
          {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </aside>

      {/* Main content */}
      <main
        className={clsx(
          'flex-1 transition-all duration-300',
          sidebarOpen ? 'ml-64' : 'ml-16'
        )}
      >
        {/* Top bar */}
        <header className="h-16 bg-gray-900 border-b border-gray-800 flex items-center px-6">
          <h1 className="text-lg font-semibold text-white">{title}</h1>
          <div className="ml-auto text-xs text-gray-500">
            {new Date().toLocaleDateString('es-CL', { dateStyle: 'long' })}
          </div>
        </header>

        {/* Page content */}
        <div className="p-6">{children}</div>
      </main>
    </div>
  );
}
