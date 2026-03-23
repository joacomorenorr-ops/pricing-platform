import React, { useState } from 'react';
import Head from 'next/head';
import { useQuery } from '@tanstack/react-query';
import Layout from '../../components/Layout';
import TrendChart from '../../components/TrendChart';
import LoadingSpinner from '../../components/LoadingSpinner';
import { fetchSkus, fetchTrends, fetchCompetitors } from '../../lib/api';
import { TrendingUp, Search } from 'lucide-react';

/** Trends analysis page */
export default function TrendsPage() {
  const [selectedSku, setSelectedSku] = useState('');
  const [days, setDays] = useState(7);

  const skusQuery = useQuery({ queryKey: ['skus-list'], queryFn: () => fetchSkus(1, 100) });
  const competitorsQuery = useQuery({ queryKey: ['competitors'], queryFn: fetchCompetitors });

  const trendQuery = useQuery({
    queryKey: ['trends', selectedSku, days],
    queryFn: () => fetchTrends(selectedSku, days),
    enabled: !!selectedSku,
  });

  const competitorNames: Record<number, string> = {};
  competitorsQuery.data?.data?.forEach((c) => { competitorNames[c.id] = c.name; });

  return (
    <Layout title="Tendencias de Precios">
      <Head><title>Tendencias | Pricing Platform</title></Head>

      <div className="space-y-4">
        {/* Controls */}
        <div className="card flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2 flex-1">
            <Search className="w-4 h-4 text-gray-400 flex-shrink-0" />
            <select
              value={selectedSku}
              onChange={(e) => setSelectedSku(e.target.value)}
              className="flex-1 bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
            >
              <option value="">Seleccionar SKU...</option>
              {skusQuery.data?.data?.map((s) => (
                <option key={s.sku} value={s.sku}>
                  {s.sku} — {s.product_name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-sm text-gray-400">Período:</span>
            {[7, 14, 30, 60, 90].map((d) => (
              <button
                key={d}
                onClick={() => setDays(d)}
                className={`px-3 py-1 text-xs rounded-full transition-colors ${
                  days === d ? 'bg-blue-600 text-white' : 'bg-gray-800 text-gray-400 hover:text-white'
                }`}
              >
                {d}d
              </button>
            ))}
          </div>
        </div>

        {/* Chart */}
        <div className="card">
          <div className="flex items-center gap-2 mb-6">
            <TrendingUp className="w-4 h-4 text-blue-400" />
            <h2 className="text-sm font-semibold text-white">
              {selectedSku ? `Historial de precios: ${selectedSku} — últimos ${days} días` : 'Selecciona un SKU para ver tendencias'}
            </h2>
          </div>

          {!selectedSku ? (
            <div className="flex items-center justify-center h-48 text-gray-500 text-sm">
              Selecciona un SKU del selector arriba para visualizar tendencias
            </div>
          ) : trendQuery.isLoading ? (
            <LoadingSpinner message="Cargando historial de precios..." />
          ) : (
            <TrendChart
              data={trendQuery.data?.data || []}
              competitorNames={competitorNames}
              title={`Evolución de precios — ${selectedSku}`}
            />
          )}
        </div>

        {/* Data table */}
        {selectedSku && trendQuery.data?.data && trendQuery.data.data.length > 0 && (
          <div className="card p-0 overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-800">
              <h3 className="text-sm font-semibold text-white">Datos de historial</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-gray-800">
                    <th className="text-left py-2 px-4 text-gray-500">Fecha</th>
                    <th className="text-left py-2 px-4 text-gray-500">Competidor</th>
                    <th className="text-right py-2 px-4 text-gray-500">Precio Prom.</th>
                    <th className="text-right py-2 px-4 text-gray-500">Mínimo</th>
                    <th className="text-right py-2 px-4 text-gray-500">Máximo</th>
                  </tr>
                </thead>
                <tbody>
                  {trendQuery.data.data.map((row, idx) => {
                    const formatP = (v: number) => new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', minimumFractionDigits: 0 }).format(v);
                    return (
                      <tr key={idx} className="border-b border-gray-800/50">
                        <td className="py-2 px-4 text-gray-400">{new Date(row.day).toLocaleDateString('es-CL')}</td>
                        <td className="py-2 px-4 text-gray-300">{competitorNames[row.competitor_id] || `Comp. ${row.competitor_id}`}</td>
                        <td className="py-2 px-4 text-right text-gray-200">{formatP(row.avg_price)}</td>
                        <td className="py-2 px-4 text-right text-green-400">{formatP(row.min_price)}</td>
                        <td className="py-2 px-4 text-right text-red-400">{formatP(row.max_price)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
