import React, { useState, useCallback } from 'react';
import Head from 'next/head';
import Layout from '../components/Layout';
import { Upload, FileSpreadsheet, Download, CheckCircle, AlertTriangle, Package } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../lib/api';

type UploadType = 'prices' | 'skus';

interface SheetSummary {
  sheet: string;
  competitorId: number;
  rows: number;
  processed: number;
}

interface UploadResult {
  mode?: string;
  sheetsProcessed?: number;
  sheetSummaries?: SheetSummary[];
  totalRows?: number;
  processed: number;
  errors: number;
  alerts?: number;
  parseErrors?: { row: number; sheet?: string; error: string }[];
}

/** Upload page for CSV/Excel files */
export default function UploadPage() {
  const [uploadType, setUploadType] = useState<UploadType>('prices');
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [result, setResult] = useState<UploadResult | null>(null);
  const [previewRows, setPreviewRows] = useState<Record<string, unknown>[]>([]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback(() => setIsDragging(false), []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const droppedFile = e.dataTransfer.files[0];
    if (droppedFile) handleFileSelect(droppedFile);
  }, []);

  const handleFileSelect = (selectedFile: File) => {
    // Accept any file with csv/xlsx/xls extension, regardless of MIME type
    const name = selectedFile.name.toLowerCase();
    if (!name.endsWith('.csv') && !name.endsWith('.xlsx') && !name.endsWith('.xls')) {
      toast.error('Solo se permiten archivos CSV, XLS o XLSX');
      return;
    }
    setFile(selectedFile);
    setResult(null);

    // Simple CSV preview
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const text = e.target?.result as string;
        const lines = text.split('\n').filter(Boolean);
        if (lines.length > 1) {
          const headers = lines[0].split(',').map((h) => h.trim().replace(/"/g, ''));
          const preview = lines.slice(1, 6).map((line) => {
            const vals = line.split(',').map((v) => v.trim().replace(/"/g, ''));
            const obj: Record<string, unknown> = {};
            headers.forEach((h, i) => (obj[h] = vals[i] || ''));
            return obj;
          });
          setPreviewRows(preview);
        }
      } catch {
        setPreviewRows([]);
      }
    };
    if (selectedFile.name.endsWith('.csv')) {
      reader.readAsText(selectedFile);
    } else {
      setPreviewRows([]);
    }
  };

  const handleUpload = async () => {
    if (!file) return;
    setIsUploading(true);
    setResult(null);

    try {
      const formData = new FormData();
      formData.append('file', file);

      const endpoint = uploadType === 'prices' ? '/api/upload/prices' : '/api/upload/own-skus';
      const res = await api.post(endpoint, formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 120000, // 2 min timeout for large XLSX files
      });

      setResult(res.data.data);
      toast.success(`${res.data.data.processed} registros procesados correctamente`);
    } catch (error: any) {
      const msg = error.response?.data?.error || 'Error al subir archivo';
      toast.error(msg);
    } finally {
      setIsUploading(false);
    }
  };

  const handleDownloadTemplate = () => {
    window.open(`/api/upload/template/${uploadType}`, '_blank');
  };

  return (
    <Layout title="Cargar Datos">
      <Head><title>Cargar Datos | Pricing Platform</title></Head>

      <div className="space-y-6 max-w-4xl mx-auto">
        {/* Type selector */}
        <div className="card">
          <h2 className="text-sm font-semibold text-white mb-4">¿Qué quieres cargar?</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              onClick={() => { setUploadType('prices'); setFile(null); setResult(null); setPreviewRows([]); }}
              className={`flex items-center gap-3 p-4 rounded-lg border transition-all ${
                uploadType === 'prices'
                  ? 'bg-blue-600/20 border-blue-500/50 text-blue-300'
                  : 'bg-gray-800/50 border-gray-700 text-gray-400 hover:border-gray-600'
              }`}
            >
              <FileSpreadsheet className="w-6 h-6" />
              <div className="text-left">
                <p className="font-medium text-sm">Precios de Competidores</p>
                <p className="text-xs opacity-70">CSV/Excel con SKU, competidor, precio</p>
                <p className="text-xs opacity-50 mt-0.5">✨ XLSX multi-hoja: cada hoja = 1 competidor</p>
              </div>
            </button>
            <button
              onClick={() => { setUploadType('skus'); setFile(null); setResult(null); setPreviewRows([]); }}
              className={`flex items-center gap-3 p-4 rounded-lg border transition-all ${
                uploadType === 'skus'
                  ? 'bg-blue-600/20 border-blue-500/50 text-blue-300'
                  : 'bg-gray-800/50 border-gray-700 text-gray-400 hover:border-gray-600'
              }`}
            >
              <Package className="w-6 h-6" />
              <div className="text-left">
                <p className="font-medium text-sm">SKUs Propios</p>
                <p className="text-xs opacity-70">CSV/Excel con tus productos y precios</p>
              </div>
            </button>
          </div>
        </div>

        {/* Download template */}
        <div className="card flex items-center justify-between">
          <div>
            <p className="text-sm text-gray-300">¿No tienes el formato correcto?</p>
            <p className="text-xs text-gray-500 mt-0.5">
              Descarga el template CSV con las columnas requeridas
            </p>
          </div>
          <button
            onClick={handleDownloadTemplate}
            className="flex items-center gap-2 px-4 py-2 bg-gray-800 hover:bg-gray-700 text-gray-200 text-sm rounded-lg transition-colors"
          >
            <Download className="w-4 h-4" />
            Descargar Template
          </button>
        </div>

        {/* Drop zone */}
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`card border-2 border-dashed transition-all cursor-pointer ${
            isDragging
              ? 'border-blue-500 bg-blue-500/5'
              : file
              ? 'border-green-500/50 bg-green-500/5'
              : 'border-gray-700 hover:border-gray-500'
          }`}
          onClick={() => document.getElementById('file-input')?.click()}
        >
          <input
            id="file-input"
            type="file"
            accept=".csv,.xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && handleFileSelect(e.target.files[0])}
          />
          <div className="flex flex-col items-center py-8 gap-3">
            {file ? (
              <>
                <CheckCircle className="w-10 h-10 text-green-400" />
                <div className="text-center">
                  <p className="text-sm font-medium text-green-300">{file.name}</p>
                  <p className="text-xs text-gray-500 mt-1">
                    {(file.size / 1024).toFixed(1)} KB · Click para cambiar archivo
                  </p>
                </div>
              </>
            ) : (
              <>
                <Upload className="w-10 h-10 text-gray-500" />
                <div className="text-center">
                  <p className="text-sm text-gray-300">Arrastra tu archivo CSV o Excel aquí</p>
                  <p className="text-xs text-gray-600 mt-1">o haz click para seleccionar</p>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Preview */}
        {previewRows.length > 0 && (
          <div className="card p-0 overflow-hidden">
            <div className="px-6 py-3 border-b border-gray-800">
              <h3 className="text-sm font-semibold text-white">Preview (primeras 5 filas)</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-gray-800">
                    {Object.keys(previewRows[0]).map((key) => (
                      <th key={key} className="text-left py-2 px-4 text-gray-500 font-medium">{key}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewRows.map((row, i) => (
                    <tr key={i} className="border-b border-gray-800/50">
                      {Object.values(row).map((val, j) => (
                        <td key={j} className="py-2 px-4 text-gray-300">{String(val)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Upload button */}
        {file && (
          <div className="flex justify-end">
            <button
              onClick={handleUpload}
              disabled={isUploading}
              className="flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium rounded-lg transition-colors"
            >
              {isUploading ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  Procesando...
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  Subir y Procesar
                </>
              )}
            </button>
          </div>
        )}

        {/* Results */}
        {result && (
          <div className="card">
            <h3 className="text-sm font-semibold text-white mb-4 flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-green-400" />
              Resultado del procesamiento
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="bg-gray-800/50 rounded-lg p-3">
                <p className="text-xs text-gray-500">Total filas</p>
                <p className="text-xl font-bold text-white">{result.totalRows}</p>
              </div>
              <div className="bg-gray-800/50 rounded-lg p-3">
                <p className="text-xs text-gray-500">Procesados</p>
                <p className="text-xl font-bold text-green-400">{result.processed}</p>
              </div>
              <div className="bg-gray-800/50 rounded-lg p-3">
                <p className="text-xs text-gray-500">Errores</p>
                <p className="text-xl font-bold text-red-400">{result.errors}</p>
              </div>
              {result.alerts !== undefined && (
                <div className="bg-gray-800/50 rounded-lg p-3">
                  <p className="text-xs text-gray-500">Alertas generadas</p>
                  <p className="text-xl font-bold text-yellow-400">{result.alerts}</p>
                </div>
              )}
            </div>
            {result.parseErrors && result.parseErrors.length > 0 && (
              <div className="mt-4">
                <p className="text-xs text-gray-500 mb-2 flex items-center gap-1">
                  <AlertTriangle className="w-3 h-3 text-yellow-400" />
                  Errores de parseo:
                </p>
                <div className="space-y-1">
                  {result.parseErrors.map((e, i) => (
                    <p key={i} className="text-xs text-red-400">
                      {e.sheet ? `[${e.sheet}] ` : ''}Fila {e.row}: {e.error}
                    </p>
                  ))}
                </div>
              </div>
            )}

            {/* Multi-sheet summaries */}
            {result.sheetSummaries && result.sheetSummaries.length > 0 && (
              <div className="mt-4">
                <p className="text-xs text-gray-500 mb-2">Desglose por hoja (competidor):</p>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-gray-800">
                        <th className="text-left py-1 px-2 text-gray-500">Hoja</th>
                        <th className="text-right py-1 px-2 text-gray-500">Filas</th>
                        <th className="text-right py-1 px-2 text-gray-500">Procesados</th>
                        <th className="text-right py-1 px-2 text-gray-500">Competidor ID</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.sheetSummaries.map((s) => (
                        <tr key={s.sheet} className="border-b border-gray-800/30">
                          <td className="py-1 px-2 text-gray-300">{s.sheet}</td>
                          <td className="py-1 px-2 text-right text-gray-400">{s.rows}</td>
                          <td className="py-1 px-2 text-right text-green-400">{s.processed}</td>
                          <td className="py-1 px-2 text-right text-blue-400">#{s.competitorId}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </Layout>
  );
}
