import React from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import Layout from '../../components/Layout';
import LoadingSpinner from '../../components/LoadingSpinner';
import { fetchRiskSkus } from '../../lib/api';
import { AlertTriangle } from 'lucide-react';

/** Risk SKUs analysis page */
export default function RisksPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['risk-skus'],
    queryFn: () => fetchRiskSkus(100),
    refetchInterval: 120000,
  });

  const formatPrice = (price: number) =>
    new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', minimumFractionDigits: 0 }).format(price);

  return (
    <Layout title="SKUs en Riesgo">
      <Head><title>SKUs en Riesgo | Pricing Platform</title></Head>

      <div className="space-y-4">
        <div className="card flex items-center gap-3">
          <AlertTriangle className="w-5 h-5 text-red-400" />
          <div>
            <h2 className="text-sm font-semibold text-white">SKUs en Riesgo</h2>
            <p className="text-xs text-gray-500">
              SKUs donde al menos un competidor ofrece un precio más bajo. Ordenados por mayor diferencia.
            </p>
          </div>
        </div>

        <div className="card p-0 overflow-hidden">
          {isLoading ? (
            <div className="p-6"><LoadingSpinner message="Analizando SKUs..." /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-800 bg-gray-900/50">
                    <th className="text-left py-3 px-4 text-gray-400 font-medium">#</th>
                    <th className="text-left py-3 px-4 text-gray-400 font-medium">SKU</th>
                    <th className="text-left py-3 px-4 text-gray-400 font-medium">Producto</th>
                    <th className="text-right py-3 px-4 text-gray-400 font-medium">Nuestro</th>
                    <th className="text-right py-3 px-4 text-gray-400 font-medium">Mínimo Comp.</th>
                    <th className="text-right py-3 px-4 text-gray-400 font-medium">Promedio Comp.</th>
                    <th className="text-right py-3 px-4 text-gray-400 font-medium">Diferencia</th>
                    <th className="text-center py-3 px-4 text-gray-400 font-medium">Comps. más baratos</th>
                    <th className="text-center py-3 px-4 text-gray-400 font-medium">Posición</th>
                  </tr>
                </thead>
                <tbody>
                  {data?.data?.map((sku, idx) => (
                    <tr key={sku.sku} className="border-b border-gray-800/50 hover:bg-gray-800/30 transition-colors">
                      <td className="py-3 px-4 text-gray-600 text-xs">{idx + 1}</td>
                      <td className="py-3 px-4">
                        <Link href={`/skus/${sku.sku}`} className="font-mono text-blue-400 hover:underline">
                          {sku.sku}
                        </Link>
                      </td>
                      <td className="py-3 px-4 text-gray-200 max-w-xs truncate">{sku.product_name}</td>
                      <td className="py-3 px-4 text-right text-gray-200">{formatPrice(sku.our_price)}</td>
                      <td className="py-3 px-4 text-right text-red-400">{formatPrice(sku.min_competitor_price)}</td>
                      <td className="py-3 px-4 text-right text-gray-400">{formatPrice(sku.avg_competitor_price)}</td>
                      <td className="py-3 px-4 text-right">
                        <span className="text-red-400 font-semibold">
                          -{Math.abs(Number(sku.max_undercut_pct)).toFixed(1)}%
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center text-yellow-400">
                        {sku.undercut_count}/{sku.competitor_count}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <span className="badge-expensive">Caro</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {(!data?.data || data.data.length === 0) && (
                <div className="p-12 text-center text-gray-500 text-sm">
                  ✅ No hay SKUs en riesgo actualmente
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}
