import React from 'react';
import { CheckCircle, Trash2, Bell, TrendingDown, TrendingUp, AlertTriangle, PackageX } from 'lucide-react';
import clsx from 'clsx';
import type { Alert } from '../lib/api';

interface AlertsListProps {
  alerts: Alert[];
  onResolve?: (id: number) => void;
  onDelete?: (id: number) => void;
  compact?: boolean;
}

const ALERT_ICONS: Record<string, React.ElementType> = {
  UNDERCUT: TrendingDown,
  OUTOFSTOCK: PackageX,
  SPIKE: TrendingUp,
  TREND_DOWN: TrendingDown,
  MARKET_LEADER: TrendingUp,
};

const SEVERITY_LABELS: Record<string, string> = {
  HIGH: 'Alta',
  MEDIUM: 'Media',
  LOW: 'Baja',
  POSITIVE: 'Positiva',
};

/**
 * List of price alerts with resolve/delete actions
 */
export default function AlertsList({ alerts, onResolve, onDelete, compact = false }: AlertsListProps) {
  if (alerts.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-gray-500">
        <Bell className="w-10 h-10 mb-3 opacity-30" />
        <p className="text-sm">No hay alertas activas</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      {alerts.map((alert) => {
        const Icon = ALERT_ICONS[alert.alert_type] || AlertTriangle;
        const isResolved = !!alert.resolved_at;

        return (
          <div
            key={alert.id}
            className={clsx(
              'flex items-start gap-3 p-3 rounded-lg border transition-opacity',
              isResolved
                ? 'opacity-50 bg-gray-900/30 border-gray-800/50'
                : 'bg-gray-900 border-gray-800',
              alert.severity === 'HIGH' && !isResolved && 'border-red-800/50 bg-red-900/5'
            )}
          >
            <div className={clsx('p-1.5 rounded-md flex-shrink-0', {
              'bg-red-500/20 text-red-400': alert.severity === 'HIGH',
              'bg-yellow-500/20 text-yellow-400': alert.severity === 'MEDIUM',
              'bg-blue-500/20 text-blue-400': alert.severity === 'LOW',
              'bg-green-500/20 text-green-400': alert.severity === 'POSITIVE',
            })}>
              <Icon className="w-4 h-4" />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-mono font-semibold text-white">{alert.sku}</span>
                <span className={clsx('text-xs px-1.5 py-0.5 rounded', {
                  'badge-high': alert.severity === 'HIGH',
                  'badge-medium': alert.severity === 'MEDIUM',
                  'badge-low': alert.severity === 'LOW',
                  'badge-positive': alert.severity === 'POSITIVE',
                })}>
                  {SEVERITY_LABELS[alert.severity]}
                </span>
                <span className="text-xs text-gray-600 bg-gray-800 px-1.5 py-0.5 rounded">
                  {alert.alert_type}
                </span>
              </div>

              {!compact && (
                <p className="text-xs text-gray-400 mt-1 truncate">{alert.product_name}</p>
              )}
              <p className="text-xs text-gray-300 mt-0.5">{alert.message}</p>

              {!compact && (
                <p className="text-xs text-gray-600 mt-1">
                  {new Date(alert.created_at).toLocaleString('es-CL')}
                  {alert.competitor_name && ` · ${alert.competitor_name}`}
                </p>
              )}
            </div>

            {!isResolved && (
              <div className="flex items-center gap-1 flex-shrink-0">
                {onResolve && (
                  <button
                    onClick={() => onResolve(alert.id)}
                    className="p-1.5 text-gray-500 hover:text-green-400 transition-colors rounded"
                    title="Resolver alerta"
                  >
                    <CheckCircle className="w-4 h-4" />
                  </button>
                )}
                {onDelete && (
                  <button
                    onClick={() => onDelete(alert.id)}
                    className="p-1.5 text-gray-500 hover:text-red-400 transition-colors rounded"
                    title="Eliminar alerta"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
