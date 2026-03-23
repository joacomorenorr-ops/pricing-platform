import React, { useState } from 'react';
import Head from 'next/head';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Layout from '../components/Layout';
import LoadingSpinner from '../components/LoadingSpinner';
import { fetchSkus, fetchCompetitors } from '../lib/api';
import api from '../lib/api';
import toast from 'react-hot-toast';
import {
  Globe, Plus, Play, Trash2, CheckCircle, XCircle, Clock, Settings, X,
} from 'lucide-react';

interface ScraperConfig {
  id: number;
  sku: string;
  product_name: string;
  competitor_id: number;
  competitor_name: string;
  url: string;
  price_selector: string;
  stock_selector: string | null;
  active: boolean;
  last_scraped_at: string | null;
  last_status: string | null;
}

interface ScraperRun {
  id: number;
  started_at: string;
  total_configs: number;
  success_count: number;
  failed_count: number;
}

/** Scraper management page */
export default function ScraperPage() {
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [isRunning, setIsRunning] = useState(false);

  // Form state
  const [formSku, setFormSku] = useState('');
  const [formCompetitorId, setFormCompetitorId] = useState('');
  const [formUrl, setFormUrl] = useState('');
  const [formPriceSelector, setFormPriceSelector] = useState('');
  const [formStockSelector, setFormStockSelector] = useState('');

  const configsQuery = useQuery({
    queryKey: ['scraper-configs'],
    queryFn: async () => {
      const res = await api.get('/api/scraper/configs');
      return res.data;
    },
  });

  const historyQuery = useQuery({
    queryKey: ['scraper-history'],
    queryFn: async () => {
      const res = await api.get('/api/scraper/history?limit=10');
      return res.data;
    },
  });

  const skusQuery = useQuery({ queryKey: ['skus-list'], queryFn: () => fetchSkus(1, 100) });
  const competitorsQuery = useQuery({ queryKey: ['competitors'], queryFn: fetchCompetitors });

  const handleRunAll = async () => {
    setIsRunning(true);
    try {
      const res = await api.post('/api/scraper/run', {});
      const data = res.data.data;
      toast.success(`Scraping completado: ${data.success}/${data.total} exitosos`);
      queryClient.invalidateQueries({ queryKey: ['scraper-configs'] });
      queryClient.invalidateQueries({ queryKey: ['scraper-history'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-kpis'] });
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Error al ejecutar scraping');
    } finally {
      setIsRunning(false);
    }
  };

  const handleAddConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/api/scraper/configs', {
        sku: formSku,
        competitorId: parseInt(formCompetitorId, 10),
        url: formUrl,
        priceSelector: formPriceSelector,
        stockSelector: formStockSelector || undefined,
      });
      toast.success('Configuración agregada');
      setShowForm(false);
      setFormSku(''); setFormCompetitorId(''); setFormUrl('');
      setFormPriceSelector(''); setFormStockSelector('');
      queryClient.invalidateQueries({ queryKey: ['scraper-configs'] });
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Error al crear configuración');
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await api.delete(`/api/scraper/configs/${id}`);
      toast.success('Configuración eliminada');
      queryClient.invalidateQueries({ queryKey: ['scraper-configs'] });
    } catch {
      toast.error('Error al eliminar');
    }
  };

  const handleToggleActive = async (id: number, active: boolean) => {
    try {
      await api.put(`/api/scraper/configs/${id}`, { active: !active });
      queryClient.invalidateQueries({ queryKey: ['scraper-configs'] });
    } catch {
      toast.error('Error al actualizar');
    }
  };

  const configs: ScraperConfig[] = configsQuery.data?.data || [];
  const history: ScraperRun[] = historyQuery.data?.data || [];

  return (
    <Layout title="Scraper">
      <Head><title>Scraper | Pricing Platform</title></Head>

      <div className="space-y-6">
        {/* Header + actions */}
        <div className="card flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Globe className="w-5 h-5 text-blue-400" />
            <div>
              <h2 className="text-sm font-semibold text-white">Configuraciones de Scraping</h2>
              <p className="text-xs text-gray-500">{configs.length} URLs configuradas</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowForm(!showForm)}
              className="flex items-center gap-2 px-3 py-2 bg-gray-800 hover:bg-gray-700 text-gray-200 text-sm rounded-lg transition-colors"
            >
              {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {showForm ? 'Cancelar' : 'Agregar URL'}
            </button>
            <button
              onClick={handleRunAll}
              disabled={isRunning || configs.length === 0}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-medium rounded-lg transition-colors"
            >
              {isRunning ? (
                <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              ) : (
                <Play className="w-4 h-4" />
              )}
              {isRunning ? 'Ejecutando...' : 'Ejecutar Todo'}
            </button>
          </div>
        </div>

        {/* Add form */}
        {showForm && (
          <form onSubmit={handleAddConfig} className="card space-y-4">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Settings className="w-4 h-4 text-blue-400" />
              Nueva Configuración de Scraping
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="text-xs text-gray-400 block mb-1">SKU</label>
                <select
                  value={formSku}
                  onChange={(e) => setFormSku(e.target.value)}
                  required
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                >
                  <option value="">Seleccionar SKU...</option>
                  {skusQuery.data?.data?.map((s) => (
                    <option key={s.sku} value={s.sku}>{s.sku} — {s.product_name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs text-gray-400 block mb-1">Competidor</label>
                <select
                  value={formCompetitorId}
                  onChange={(e) => setFormCompetitorId(e.target.value)}
                  required
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                >
                  <option value="">Seleccionar competidor...</option>
                  {competitorsQuery.data?.data?.map((c) => (
                    <option key={c.id} value={c.id}>{c.name} ({c.domain})</option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="text-xs text-gray-400 block mb-1">URL del producto</label>
                <input
                  type="url"
                  value={formUrl}
                  onChange={(e) => setFormUrl(e.target.value)}
                  required
                  placeholder="https://competidor.cl/producto/neumatico-205"
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="text-xs text-gray-400 block mb-1">Selector CSS del precio *</label>
                <input
                  type="text"
                  value={formPriceSelector}
                  onChange={(e) => setFormPriceSelector(e.target.value)}
                  required
                  placeholder=".product-price, #price, span.price"
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white font-mono focus:outline-none focus:border-blue-500"
                />
              </div>
              <div>
                <label className="text-xs text-gray-400 block mb-1">Selector CSS de stock (opcional)</label>
                <input
                  type="text"
                  value={formStockSelector}
                  onChange={(e) => setFormStockSelector(e.target.value)}
                  placeholder=".stock-status, .availability"
                  className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white font-mono focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                className="px-4 py-2 bg-green-600 hover:bg-green-500 text-white text-sm font-medium rounded-lg transition-colors"
              >
                Guardar Configuración
              </button>
            </div>
          </form>
        )}

        {/* Configs table */}
        <div className="card p-0 overflow-hidden">
          {configsQuery.isLoading ? (
            <div className="p-6"><LoadingSpinner message="Cargando configuraciones..." /></div>
          ) : configs.length === 0 ? (
            <div className="p-12 text-center text-gray-500 text-sm">
              <Globe className="w-10 h-10 mx-auto mb-3 opacity-30" />
              <p>No hay URLs configuradas</p>
              <p className="text-xs mt-1">Agrega una URL de competidor para empezar a scrapear</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-gray-800 bg-gray-900/50">
                    <th className="text-left py-3 px-4 text-gray-400 font-medium">SKU</th>
                    <th className="text-left py-3 px-4 text-gray-400 font-medium">Competidor</th>
                    <th className="text-left py-3 px-4 text-gray-400 font-medium">URL</th>
                    <th className="text-left py-3 px-4 text-gray-400 font-medium">Selector</th>
                    <th className="text-center py-3 px-4 text-gray-400 font-medium">Estado</th>
                    <th className="text-center py-3 px-4 text-gray-400 font-medium">Último scrape</th>
                    <th className="text-center py-3 px-4 text-gray-400 font-medium">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {configs.map((config) => (
                    <tr key={config.id} className="border-b border-gray-800/50 hover:bg-gray-800/30">
                      <td className="py-3 px-4 font-mono text-blue-400 text-xs">{config.sku}</td>
                      <td className="py-3 px-4 text-gray-300 text-xs">{config.competitor_name}</td>
                      <td className="py-3 px-4 text-gray-400 text-xs max-w-xs truncate">
                        <a href={config.url} target="_blank" rel="noopener noreferrer" className="hover:text-blue-400">
                          {config.url.replace(/^https?:\/\//, '').substring(0, 40)}...
                        </a>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-gray-500">{config.price_selector}</td>
                      <td className="py-3 px-4 text-center">
                        {config.last_status?.startsWith('SUCCESS') ? (
                          <CheckCircle className="w-4 h-4 text-green-400 mx-auto" />
                        ) : config.last_status?.startsWith('FAILED') ? (
                          <span title={config.last_status}><XCircle className="w-4 h-4 text-red-400 mx-auto" /></span>
                        ) : (
                          <Clock className="w-4 h-4 text-gray-600 mx-auto" />
                        )}
                      </td>
                      <td className="py-3 px-4 text-center text-xs text-gray-500">
                        {config.last_scraped_at
                          ? new Date(config.last_scraped_at).toLocaleString('es-CL')
                          : '—'}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1">
                          <button
                            onClick={() => handleToggleActive(config.id, config.active)}
                            className={`p-1.5 rounded transition-colors ${
                              config.active ? 'text-green-400 hover:text-green-300' : 'text-gray-600 hover:text-gray-400'
                            }`}
                            title={config.active ? 'Desactivar' : 'Activar'}
                          >
                            <CheckCircle className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(config.id)}
                            className="p-1.5 text-gray-500 hover:text-red-400 rounded transition-colors"
                            title="Eliminar"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* History */}
        {history.length > 0 && (
          <div className="card p-0 overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-800">
              <h3 className="text-sm font-semibold text-white">Historial de Ejecuciones</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-gray-800">
                    <th className="text-left py-2 px-4 text-gray-500">Fecha</th>
                    <th className="text-center py-2 px-4 text-gray-500">Total</th>
                    <th className="text-center py-2 px-4 text-gray-500">Exitosos</th>
                    <th className="text-center py-2 px-4 text-gray-500">Fallidos</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((run) => (
                    <tr key={run.id} className="border-b border-gray-800/50">
                      <td className="py-2 px-4 text-gray-400">
                        {new Date(run.started_at).toLocaleString('es-CL')}
                      </td>
                      <td className="py-2 px-4 text-center text-gray-300">{run.total_configs}</td>
                      <td className="py-2 px-4 text-center text-green-400">{run.success_count}</td>
                      <td className="py-2 px-4 text-center text-red-400">{run.failed_count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
