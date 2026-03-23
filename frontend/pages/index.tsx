import React from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import Layout from '../components/Layout';
import DashboardCards from '../components/DashboardCards';
import AlertsList from '../components/AlertsList';
import LoadingSpinner from '../components/LoadingSpinner';
import { fetchDashboardKPIs, fetchRiskSkus, fetchAlerts, resolveAlert, deleteAlert } from '../lib/api';
import toast from 'react-hot-toast';
import { ArrowRight, RefreshCw } from 'lucide-react';

/** Main dashboard page */
export default function Dashboard() {
  const kpisQuery = useQuery({ queryKey: ['dashboard-kpis'], queryFn: fetchDashboardKPIs, refetchInterval: 60000 });
  const riskQuery = useQuery({ queryKey: ['risk-skus-preview'], queryFn: () => fetchRiskSkus(10) });
  const alertsQuery = useQuery({ queryKey: ['alerts-preview'], queryFn: () => fetchAlerts(1) });

  const handleResolve = async (id: number) => {
    try {
      await resolveAlert(id);
      alertsQuery.refetch();
      kpisQuery.refetch();
      toast.success('Alerta resuelta');
    } catch {
      toast.error('Error al resolver alerta');
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await deleteAlert(id);
      alertsQuery.refetch();
      kpisQuery.refetch();
      toast.success('Alerta eliminada');
    } catch {
      toast.error('Error al eliminar alerta');
    }
  };

  return (
    <Layout title="Dashboard">
      <Head><title>Dashboard | Pricing Platform</title></Head>

      <div className="space-y-6">
        {/* KPI Cards */}
        {kpisQuery.isLoading ? (
          <LoadingSpinner message="Cargando KPIs..." />
        ) : kpisQuery.data?.data ? (
          <DashboardCards kpis={kpisQuery.data.data} />
        ) : (
          <div className="text-red-400 text-sm">Error cargando KPIs</div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Risk SKUs Preview */}
          <div className="card">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-white">SKUs en Riesgo</h2>
              <Link href="/analysis/risks" className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1">
                Ver todos <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
            {riskQuery.isLoading ? (
              <LoadingSpinner size="sm" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-gray-800">
                      <th className="text-left py-2 px-2 text-gray-500">SKU</th>
                      <th className="text-right py-2 px-2 text-gray-500">Nuestro</th>
                      <th className="text-right py-2 px-2 text-gray-500">Mín Comp.</th>
                      <th className="text-right py-2 px-2 text-gray-500">Diferencia</th>
                    </tr>
                  </thead>
                  <tbody>
                    {riskQuery.data?.data?.slice(0, 8).map((sku) => (
                      <tr key={sku.sku} className="border-b border-gray-800/50 hover:bg-gray-800/30">
                        <td className="py-2 px-2">
                          <Link href={`/skus/${sku.sku}`} className="text-blue-400 hover:underline font-mono">
                            {sku.sku}
                          </Link>
                        </td>
                        <td className="py-2 px-2 text-right text-gray-300">
                          {new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', minimumFractionDigits: 0 }).format(sku.our_price)}
                        </td>
                        <td className="py-2 px-2 text-right text-red-400">
                          {new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', minimumFractionDigits: 0 }).format(sku.min_competitor_price)}
                        </td>
                        <td className="py-2 px-2 text-right text-red-400">
                          -{Math.abs(Number(sku.max_undercut_pct)).toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Alerts Preview */}
          <div className="card">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-sm font-semibold text-white">Alertas Recientes</h2>
              <Link href="/alerts" className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1">
                Ver todas <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
            {alertsQuery.isLoading ? (
              <LoadingSpinner size="sm" />
            ) : (
              <AlertsList
                alerts={alertsQuery.data?.data?.slice(0, 5) || []}
                onResolve={handleResolve}
                onDelete={handleDelete}
                compact
              />
            )}
          </div>
        </div>

        {/* Refresh button */}
        <div className="flex justify-end">
          <button
            onClick={() => { kpisQuery.refetch(); riskQuery.refetch(); alertsQuery.refetch(); }}
            className="flex items-center gap-2 text-xs text-gray-400 hover:text-white transition-colors px-3 py-2 bg-gray-800 rounded-lg"
          >
            <RefreshCw className="w-3 h-3" /> Actualizar datos
          </button>
        </div>
      </div>
    </Layout>
  );
}
