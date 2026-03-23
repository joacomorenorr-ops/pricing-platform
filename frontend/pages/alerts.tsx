import React, { useState } from 'react';
import Head from 'next/head';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Layout from '../components/Layout';
import AlertsList from '../components/AlertsList';
import LoadingSpinner from '../components/LoadingSpinner';
import { fetchAlerts, resolveAlert, deleteAlert } from '../lib/api';
import toast from 'react-hot-toast';
import { Bell, Filter } from 'lucide-react';

const SEVERITY_FILTERS = ['ALL', 'HIGH', 'MEDIUM', 'LOW', 'POSITIVE'];

/** Alerts management page */
export default function AlertsPage() {
  const [severityFilter, setSeverityFilter] = useState('ALL');
  const [showResolved, setShowResolved] = useState(false);
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['alerts', severityFilter, showResolved],
    queryFn: () => fetchAlerts(
      1,
      severityFilter !== 'ALL' ? severityFilter : undefined,
      showResolved ? undefined : false
    ),
    refetchInterval: 30000,
  });

  const handleResolve = async (id: number) => {
    try {
      await resolveAlert(id);
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-kpis'] });
      toast.success('Alerta resuelta');
    } catch {
      toast.error('Error al resolver alerta');
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await deleteAlert(id);
      queryClient.invalidateQueries({ queryKey: ['alerts'] });
      toast.success('Alerta eliminada');
    } catch {
      toast.error('Error al eliminar alerta');
    }
  };

  return (
    <Layout title="Centro de Alertas">
      <Head><title>Alertas | Pricing Platform</title></Head>

      <div className="space-y-4">
        {/* Filters */}
        <div className="card flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-gray-400" />
            <span className="text-sm text-gray-400">Severidad:</span>
            <div className="flex gap-1">
              {SEVERITY_FILTERS.map((s) => (
                <button
                  key={s}
                  onClick={() => setSeverityFilter(s)}
                  className={`px-3 py-1 text-xs rounded-full transition-colors ${
                    severityFilter === s
                      ? 'bg-blue-600 text-white'
                      : 'bg-gray-800 text-gray-400 hover:text-white'
                  }`}
                >
                  {s === 'ALL' ? 'Todas' : s}
                </button>
              ))}
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm text-gray-400 cursor-pointer ml-auto">
            <input
              type="checkbox"
              checked={showResolved}
              onChange={(e) => setShowResolved(e.target.checked)}
              className="accent-blue-500"
            />
            Mostrar resueltas
          </label>
        </div>

        {/* Alerts */}
        <div className="card">
          <div className="flex items-center gap-2 mb-4">
            <Bell className="w-4 h-4 text-blue-400" />
            <h2 className="text-sm font-semibold text-white">
              {data?.data?.length || 0} alertas
            </h2>
          </div>

          {isLoading ? (
            <LoadingSpinner message="Cargando alertas..." />
          ) : (
            <AlertsList
              alerts={data?.data || []}
              onResolve={handleResolve}
              onDelete={handleDelete}
            />
          )}
        </div>
      </div>
    </Layout>
  );
}
