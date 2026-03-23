import React, { useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import Layout from '../components/Layout';
import LoadingSpinner from '../components/LoadingSpinner';
import { fetchSkus, type ApiResponse, type SKU } from '../lib/api';
import { Search, ChevronLeft, ChevronRight, ExternalLink } from 'lucide-react';

const MARKET_BADGE: Record<string, string> = {
  LOWEST: 'badge-lowest',
  COMPETITIVE: 'badge-competitive',
  EXPENSIVE: 'badge-expensive',
};

const MARKET_LABEL: Record<string, string> = {
  LOWEST: 'Más Barato',
  COMPETITIVE: 'Competitivo',
  EXPENSIVE: 'Caro',
};

/** SKUs listing page with pagination and search */
export default function SkusPage() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');

  const { data, isLoading, isError } = useQuery<ApiResponse<SKU[]>>({
    queryKey: ['skus', page, search],
    queryFn: () => fetchSkus(page, 25, search || undefined),
    placeholderData: keepPreviousData,
  });

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setSearch(searchInput);
    setPage(1);
  };

  const formatPrice = (price: number) =>
    new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', minimumFractionDigits: 0 }).format(price);

  return (
    <Layout title="SKUs">
      <Head><title>SKUs | Pricing Platform</title></Head>

      <div className="space-y-4">
        <div className="card">
          <form onSubmit={handleSearch} className="flex gap-3">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Buscar por SKU o nombre del producto..."
                className="w-full bg-gray-800 border border-gray-700 rounded-lg pl-9 pr-4 py-2 text-sm text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium rounded-lg transition-colors"
            >
              Buscar
            </button>
          </form>
        </div>

        <div className="card p-0 overflow-hidden">
          <div className="px-6 py-4 border-b border-gray-800 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">
              {data?.pagination?.total?.toLocaleString('es-CL') || '—'} SKUs totales
            </h2>
          </div>

          {isLoading ? (
            <div className="p-6"><LoadingSpinner message="Cargando SKUs..." /></div>
          ) : isError ? (
            <div className="p-6 text-red-400 text-sm">Error cargando SKUs. Verifica que el backend esté activo.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-800 bg-gray-900/50">
                    <th className="text-left py-3 px-4 text-gray-400 font-medium">SKU</th>
                    <th className="text-left py-3 px-4 text-gray-400 font-medium">Producto</th>
                    <th className="text-left py-3 px-4 text-gray-400 font-medium">Categoría</th>
                    <th className="text-right py-3 px-4 text-gray-400 font-medium">Nuestro Precio</th>
                    <th className="text-right py-3 px-4 text-gray-400 font-medium">Precio Mín Comp.</th>
                    <th className="text-right py-3 px-4 text-gray-400 font-medium">Margen</th>
                    <th className="text-center py-3 px-4 text-gray-400 font-medium">Posición</th>
                    <th className="text-center py-3 px-4 text-gray-400 font-medium">Comps.</th>
                    <th className="text-center py-3 px-4 text-gray-400 font-medium">Detalle</th>
                  </tr>
                </thead>
                <tbody>
                  {data?.data?.map((sku) => (
                    <tr key={sku.sku} className="border-b border-gray-800/50 hover:bg-gray-800/30 transition-colors">
                      <td className="py-3 px-4 font-mono text-blue-400">{sku.sku}</td>
                      <td className="py-3 px-4 text-gray-200 max-w-xs truncate">{sku.product_name}</td>
                      <td className="py-3 px-4 text-gray-400 text-xs">{sku.category || '—'}</td>
                      <td className="py-3 px-4 text-right text-gray-200">{formatPrice(sku.our_price)}</td>
                      <td className="py-3 px-4 text-right">
                        {sku.min_price
                          ? <span className={sku.min_price < sku.our_price ? 'text-red-400' : 'text-green-400'}>{formatPrice(sku.min_price)}</span>
                          : <span className="text-gray-600">—</span>}
                      </td>
                      <td className="py-3 px-4 text-right text-gray-300">
                        {sku.margin_pct ? `${Number(sku.margin_pct).toFixed(1)}%` : '—'}
                      </td>
                      <td className="py-3 px-4 text-center">
                        {sku.market_position ? (
                          <span className={MARKET_BADGE[sku.market_position] || ''}>
                            {MARKET_LABEL[sku.market_position]}
                          </span>
                        ) : <span className="text-gray-600">—</span>}
                      </td>
                      <td className="py-3 px-4 text-center text-gray-400">{sku.competitor_count}</td>
                      <td className="py-3 px-4 text-center">
                        <Link href={`/skus/${sku.sku}`} className="text-blue-400 hover:text-blue-300">
                          <ExternalLink className="w-4 h-4" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {data?.pagination && (() => {
            const pagination = data.pagination;
            return (
              <div className="px-6 py-4 border-t border-gray-800 flex items-center justify-between">
                <span className="text-xs text-gray-500">
                  Página {pagination.page} de {pagination.pages}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page === 1}
                    className="p-2 text-gray-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors bg-gray-800 rounded-lg"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="text-sm text-gray-400 px-2">{page}</span>
                  <button
                    onClick={() => setPage((p) => Math.min(pagination.pages, p + 1))}
                    disabled={page === pagination.pages}
                    className="p-2 text-gray-400 hover:text-white disabled:opacity-30 disabled:cursor-not-allowed transition-colors bg-gray-800 rounded-lg"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })()}
        </div>
      </div>
    </Layout>
  );
}
