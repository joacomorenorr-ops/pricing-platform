import React from 'react';
import { Package, Users, Bell, AlertTriangle, TrendingUp, DollarSign } from 'lucide-react';
import type { DashboardKPIs } from '../lib/api';

interface KPICardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: React.ElementType;
  color: string;
  trend?: string;
}

/** Single KPI card component */
function KPICard({ title, value, subtitle, icon: Icon, color, trend }: KPICardProps) {
  return (
    <div className="card flex items-start gap-4">
      <div className={`p-3 rounded-lg ${color}`}>
        <Icon className="w-5 h-5" />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm text-gray-400 truncate">{title}</p>
        <p className="text-2xl font-bold text-white mt-0.5">{value}</p>
        {subtitle && <p className="text-xs text-gray-500 mt-1">{subtitle}</p>}
        {trend && <p className="text-xs text-green-400 mt-1">{trend}</p>}
      </div>
    </div>
  );
}

interface DashboardCardsProps {
  kpis: DashboardKPIs;
}

/** Dashboard KPI cards grid */
export default function DashboardCards({ kpis }: DashboardCardsProps) {
  const cards: KPICardProps[] = [
    {
      title: 'Total SKUs',
      value: kpis.total_skus?.toLocaleString('es-CL') || 0,
      subtitle: 'SKUs activos monitoreados',
      icon: Package,
      color: 'bg-blue-500/20 text-blue-400',
    },
    {
      title: 'Competidores',
      value: kpis.total_competitors || 0,
      subtitle: 'Competidores activos',
      icon: Users,
      color: 'bg-purple-500/20 text-purple-400',
    },
    {
      title: 'Alertas Abiertas',
      value: kpis.open_alerts || 0,
      subtitle: `${kpis.high_alerts || 0} de alta severidad`,
      icon: Bell,
      color: kpis.high_alerts > 0 ? 'bg-red-500/20 text-red-400' : 'bg-yellow-500/20 text-yellow-400',
    },
    {
      title: 'SKUs en Riesgo',
      value: kpis.expensive_skus || 0,
      subtitle: 'Precio más caro que competencia',
      icon: AlertTriangle,
      color: 'bg-red-500/20 text-red-400',
    },
    {
      title: 'Líderes de Mercado',
      value: kpis.market_leader_skus || 0,
      subtitle: 'Tenemos el precio más bajo',
      icon: TrendingUp,
      color: 'bg-green-500/20 text-green-400',
    },
    {
      title: 'Margen Promedio',
      value: kpis.avg_margin_pct ? `${Number(kpis.avg_margin_pct).toFixed(1)}%` : '—',
      subtitle: 'Margen sobre precio de venta',
      icon: DollarSign,
      color: 'bg-emerald-500/20 text-emerald-400',
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {cards.map((card) => (
        <KPICard key={card.title} {...card} />
      ))}
    </div>
  );
}
