import React from 'react';
import { ExternalLink, CheckCircle, XCircle } from 'lucide-react';
import clsx from 'clsx';
import type { CompetitorPrice } from '../lib/api';

interface PriceComparisonTableProps {
  comparison: CompetitorPrice[];
  ourPrice: number;
}

/** Format price in Chilean Pesos */
function formatCLP(value: number | null): string {
  if (value === null || value === undefined) return '—';
  return new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency: 'CLP',
    minimumFractionDigits: 0,
  }).format(value);
}

/** Get color class for price difference */
function getDiffColor(diff: number | null): string {
  if (diff === null) return 'text-gray-500';
  if (diff < -15) return 'text-red-400 font-semibold';
  if (diff < 0) return 'text-yellow-400';
  if (diff > 0) return 'text-green-400';
  return 'text-gray-400';
}

/**
 * Table showing competitor prices compared to our price
 */
export default function PriceComparisonTable({ comparison, ourPrice }: PriceComparisonTableProps) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-gray-800">
            <th className="text-left py-3 px-4 text-gray-400 font-medium">Competidor</th>
            <th className="text-right py-3 px-4 text-gray-400 font-medium">Precio</th>
            <th className="text-right py-3 px-4 text-gray-400 font-medium">vs Nuestro</th>
            <th className="text-center py-3 px-4 text-gray-400 font-medium">Stock</th>
            <th className="text-center py-3 px-4 text-gray-400 font-medium">Actualizado</th>
            <th className="text-center py-3 px-4 text-gray-400 font-medium">URL</th>
          </tr>
        </thead>
        <tbody>
          {/* Our price row */}
          <tr className="border-b border-blue-800/50 bg-blue-900/10">
            <td className="py-3 px-4 font-semibold text-blue-300">🏠 Nuestro Precio</td>
            <td className="py-3 px-4 text-right font-bold text-blue-300">{formatCLP(ourPrice)}</td>
            <td className="py-3 px-4 text-right text-gray-500">—</td>
            <td className="py-3 px-4 text-center"><CheckCircle className="w-4 h-4 text-green-400 mx-auto" /></td>
            <td className="py-3 px-4 text-center text-gray-500">—</td>
            <td className="py-3 px-4 text-center">—</td>
          </tr>
          {comparison.map((comp) => (
            <tr
              key={comp.competitor_id}
              className={clsx(
                'border-b border-gray-800/50 hover:bg-gray-800/30 transition-colors',
                comp.diff_pct !== null && comp.diff_pct < -15 && 'bg-red-900/5'
              )}
            >
              <td className="py-3 px-4 text-gray-200">{comp.competitor_name}</td>
              <td className="py-3 px-4 text-right text-gray-200">
                {comp.competitor_price ? formatCLP(comp.competitor_price) : <span className="text-gray-600">Sin datos</span>}
              </td>
              <td className={clsx('py-3 px-4 text-right', getDiffColor(comp.diff_pct))}>
                {comp.diff_pct !== null
                  ? `${comp.diff_pct > 0 ? '+' : ''}${Number(comp.diff_pct).toFixed(1)}%`
                  : '—'}
              </td>
              <td className="py-3 px-4 text-center">
                {comp.competitor_price !== null ? (
                  comp.in_stock
                    ? <CheckCircle className="w-4 h-4 text-green-400 mx-auto" />
                    : <XCircle className="w-4 h-4 text-red-400 mx-auto" />
                ) : (
                  <span className="text-gray-600 text-xs">—</span>
                )}
              </td>
              <td className="py-3 px-4 text-center text-xs text-gray-500">
                {comp.scraped_at
                  ? new Date(comp.scraped_at).toLocaleDateString('es-CL')
                  : '—'}
              </td>
              <td className="py-3 px-4 text-center">
                {comp.url ? (
                  <a href={comp.url} target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:text-blue-300">
                    <ExternalLink className="w-4 h-4" />
                  </a>
                ) : <span className="text-gray-600">—</span>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
