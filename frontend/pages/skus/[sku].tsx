import React from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import Layout from '../../components/Layout';
import PriceComparisonTable from '../../components/PriceComparisonTable';
import TrendChart from '../../components/TrendChart';
import LoadingSpinner from '../../components/LoadingSpinner';
import { fetchSkuComparison, fetchTrends, fetchCompetitors } from '../../lib/api';
import { ArrowLeft, Package, TrendingUp, DollarSign } from 'lucide-react';

const MARKET_BADGE: Record<string, string> = {
  LOWEST: 'badge-lowest',
  COMPETITIVE: 'badge-competitive',
  EXPENSIVE: 'badge-expensive',
};

const MARKET_LABEL: Record<string, string> = {
  LOWEST: '🏆 Precio más bajo del mercado',
  COMPETITIVE: '✅ Precio competitivo',
  EXPENSIVE: '⚠️ Precio más caro',
};

/** SKU detail page with competitor comparison and trend chart */
export default function SkuDetail() {
  const router = useRouter();
  const sku = router.query.sku as string;

  const compQuery = useQuery({
    queryKey: ['sku-comparison', sku],
    queryFn: () => fetchSkuComparison(sku),
    enabled: !!sku,
  });

  const trendQuery = useQuery({
    queryKey: ['sku-trends', sku],
    queryFn: () => fetchTrends(sku, 7),
    enabled: !!sku,
  });

  const competitorsQuery = useQuery({
    queryKey: ['competitors'],
    queryFn: fetchCompetitors,
  });

  const competitorNames: Record<number, string> = {};
  competitorsQuery.data?.data?.forEach((c) => { competitorNames[c.id] = c.name; });

  const formatPrice = (price: number) =>
    new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', minimumFractionDigits: 0 }).format(price);

  if (compQuery.isLoading) return <Layout title="SKU"><LoadingSpinner message="Cargando SKU..." /></Layout>;

  const skuData = compQuery.data?.data?.sku;
  const comparison = compQuery.data?.data?.comparison || [];

  if (!skuData) {
    return (
      <Layout title="SKU no encontrado">
        <div className="text-center py-20">
          <p className="text-red-400 mb-4">SKU no encontrado</p>
          <Link href="/skus" className="text-blue-400 hover:underline">← Volver a SKUs</Link>
        </div>
      </Layout>
    );
  }

  return (
    <Layout title={skuData.product_name}>
      <Head><title>{sku} | Pricing Platform</title></Head>

      <div className="space-y-6">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-sm text-gray-400">
          <Link href="/skus" className="hover:text-white flex items-center gap-1">
            <ArrowLeft className="w-4 h-4" /> SKUs
          </Link>
          <span>/</span>
          <span className="text-white font-mono">{sku}</span>
        </div>

        {/* Header */}
        <div className="card">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-3 mb-1">
                <Package className="w-5 h-5 text-blue-400" />
                <h1 className="text-xl font-bold text-white">{skuData.product_name}</h1>
              </div>
              <p className="text-gray-500 text-sm">
                SKU: <span className="font-mono text-gray-300">{sku}</span>
                {skuData.category && <> · Categoría: <span className="text-gray-300">{skuData.category}</span></>}
              </p>
              {skuData.market_position && (
                <p className="mt-2 text-sm">
                  <span className={MARKET_BADGE[skuData.market_position] || ''}>
                    {MARKET_LABEL[skuData.market_position]}
                  </span>
                </p>
              )}
            </div>
            <div className="text-right">
              <p className="text-2xl font-bold text-white">{formatPrice(skuData.our_price)}</p>
              <p className="text-xs text-gray-500 mt-1">Nuestro precio</p>
            </div>
          </div>

          {/* Stats row */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6 pt-6 border-t border-gray-800">
            <div>
              <p className="text-xs text-gray-500">Costo</p>
              <p className="text-sm font-semibold text-white">{formatPrice(skuData.cost)}</p>
            </div>
            <div>
              <p className="text-xs text-gray-500">Margen</p>
              <p className="text-sm font-semibold text-green-400">
                {skuData.margin_pct ? `${Number(skuData.margin_pct).toFixed(1)}%` : '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-500">Precio Promedio Mercado</p>
              <p className="text-sm font-semibold text-white">
                {skuData.avg_price ? formatPrice(skuData.avg_price) : '—'}
              </p>
            </div>
            <div>
              <p className="text-xs text-gray-500">Stock</p>
              <p className={`text-sm font-semibold ${skuData.stock > 0 ? 'text-green-400' : 'text-red-400'}`}>
                {skuData.stock?.toLocaleString('es-CL')} unid.
              </p>
            </div>
          </div>
        </div>

        {/* Comparison Table */}
        <div className="card p-0 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-800">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-blue-400" />
              Comparativa de Precios con Competidores
            </h2>
          </div>
          <PriceComparisonTable comparison={comparison} ourPrice={skuData.our_price} />
        </div>

        {/* Trend Chart */}
        <div className="card">
          <h2 className="text-sm font-semibold text-white flex items-center gap-2 mb-6">
            <TrendingUp className="w-4 h-4 text-blue-400" />
            Historial de Precios — Últimos 7 días
          </h2>
          {trendQuery.isLoading ? (
            <LoadingSpinner size="sm" message="Cargando historial..." />
          ) : (
            <TrendChart
              data={trendQuery.data?.data || []}
              competitorNames={competitorNames}
            />
          )}
        </div>
      </div>
    </Layout>
  );
}
