import React from 'react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from 'recharts';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import type { TrendPoint } from '../lib/api';

interface TrendChartProps {
  data: TrendPoint[];
  competitorNames?: Record<number, string>;
  title?: string;
}

const CHART_COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#f97316'];

/** Format price for tooltip */
function formatPrice(value: number): string {
  return new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency: 'CLP',
    minimumFractionDigits: 0,
  }).format(value);
}

/**
 * Price trend line chart using Recharts
 */
export default function TrendChart({ data, competitorNames = {}, title }: TrendChartProps) {
  // Use Array.from() to avoid TS downlevel iteration issues with Set when target is ES5.
  const competitorIds = Array.from(new Set(data.map((d) => d.competitor_id)));

  const chartData = Array.from(new Set(data.map((d) => d.day))).map((day) => {
    const point: Record<string, unknown> = {
      day: format(new Date(day), 'dd MMM', { locale: es }),
    };
    for (const compId of competitorIds) {
      const match = data.find((d) => d.day === day && d.competitor_id === compId);
      point[`comp_${compId}`] = match ? parseFloat(String(match.avg_price)) : null;
    }
    return point;
  });

  if (chartData.length === 0) {
    return (
      <div className="flex items-center justify-center h-48 text-gray-500 text-sm">
        No hay datos de historial disponibles
      </div>
    );
  }

  return (
    <div>
      {title && <h3 className="text-sm font-medium text-gray-400 mb-4">{title}</h3>}
      <ResponsiveContainer width="100%" height={300}>
        <LineChart data={chartData} margin={{ top: 5, right: 20, left: 20, bottom: 5 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
          <XAxis dataKey="day" tick={{ fill: '#6b7280', fontSize: 12 }} />
          <YAxis
            tick={{ fill: '#6b7280', fontSize: 12 }}
            tickFormatter={(v) => new Intl.NumberFormat('es-CL', { notation: 'compact' }).format(v)}
          />
          <Tooltip
            contentStyle={{ backgroundColor: '#1f2937', border: '1px solid #374151', borderRadius: '8px' }}
            labelStyle={{ color: '#9ca3af' }}
            formatter={(value: number, name: string) => [
              formatPrice(value),
              competitorNames[parseInt(name.replace('comp_', ''))] || name,
            ]}
          />
          <Legend
            formatter={(value) => competitorNames[parseInt(value.replace('comp_', ''))] || value}
            wrapperStyle={{ color: '#9ca3af', fontSize: 12 }}
          />
          {competitorIds.map((compId, idx) => (
            <Line
              key={compId}
              type="monotone"
              dataKey={`comp_${compId}`}
              stroke={CHART_COLORS[idx % CHART_COLORS.length]}
              strokeWidth={2}
              dot={false}
              connectNulls
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
