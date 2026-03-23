import axios, { AxiosInstance, AxiosError } from 'axios';

const BASE_URL =
  typeof window === 'undefined'
    ? process.env.API_INTERNAL_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'
    : process.env.NEXT_PUBLIC_API_URL || '';

/** Axios instance with default config */
const api: AxiosInstance = axios.create({
  baseURL: BASE_URL,
  timeout: 30000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Response interceptor for error handling
api.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    if (error.response?.status === 401) {
      if (typeof window !== 'undefined') {
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

// ============================================================
// TYPE DEFINITIONS
// ============================================================

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  pages: number;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  pagination?: PaginationMeta;
  error?: string;
}

export interface SKU {
  sku: string;
  product_name: string;
  category: string;
  our_price: number;
  cost: number;
  stock: number;
  avg_price: number | null;
  min_price: number | null;
  max_price: number | null;
  market_position: 'LOWEST' | 'COMPETITIVE' | 'EXPENSIVE' | null;
  competitor_count: number;
  margin_pct: number;
}

export interface Competitor {
  id: number;
  name: string;
  domain: string;
  priority: number;
  active: boolean;
}

export interface CompetitorPrice {
  competitor_id: number;
  competitor_name: string;
  domain: string;
  competitor_price: number | null;
  in_stock: boolean;
  url: string | null;
  scraped_at: string;
  our_price: number;
  diff_pct: number | null;
}

export interface Alert {
  id: number;
  sku: string;
  product_name: string;
  alert_type: 'UNDERCUT' | 'OUTOFSTOCK' | 'SPIKE' | 'TREND_DOWN' | 'MARKET_LEADER';
  severity: 'HIGH' | 'MEDIUM' | 'LOW' | 'POSITIVE';
  competitor_name: string | null;
  message: string;
  created_at: string;
  resolved_at: string | null;
}

export interface DashboardKPIs {
  total_skus: number;
  total_competitors: number;
  open_alerts: number;
  high_alerts: number;
  market_leader_skus: number;
  expensive_skus: number;
  avg_margin_pct: number;
}

export interface RiskSku {
  sku: string;
  product_name: string;
  category: string;
  our_price: number;
  min_competitor_price: number;
  max_competitor_price: number;
  avg_competitor_price: number;
  competitor_count: number;
  undercut_count: number;
  max_undercut_pct: number;
  market_position: string;
  volatility: number;
}

export interface TrendPoint {
  day: string;
  competitor_id: number;
  avg_price: number;
  min_price: number;
  max_price: number;
}

// ============================================================
// API FUNCTIONS
// ============================================================

/** Fetch paginated SKUs */
export async function fetchSkus(page = 1, limit = 25, search?: string, category?: string) {
  const params = { page, limit, ...(search && { search }), ...(category && { category }) };
  const res = await api.get<ApiResponse<SKU[]>>('/api/skus', { params });
  return res.data;
}

/** Fetch single SKU */
export async function fetchSku(sku: string) {
  const res = await api.get<ApiResponse<SKU>>(`/api/skus/${sku}`);
  return res.data;
}

/** Fetch SKU comparison */
export async function fetchSkuComparison(sku: string) {
  const res = await api.get<ApiResponse<{ sku: SKU; comparison: CompetitorPrice[] }>>(`/api/skus/${sku}/comparison`);
  return res.data;
}

/** Fetch dashboard KPIs */
export async function fetchDashboardKPIs() {
  const res = await api.get<ApiResponse<DashboardKPIs>>('/api/analysis/dashboard');
  return res.data;
}

/** Fetch risk SKUs */
export async function fetchRiskSkus(limit = 100) {
  const res = await api.get<ApiResponse<RiskSku[]>>('/api/analysis/risk-skus', { params: { limit } });
  return res.data;
}

/** Fetch market position for a SKU */
export async function fetchMarketPosition(sku: string) {
  const res = await api.get(`/api/analysis/market-position/${sku}`);
  return res.data;
}

/** Fetch price trends */
export async function fetchTrends(sku: string, days = 7) {
  const res = await api.get<ApiResponse<TrendPoint[]>>(`/api/analysis/trends/${sku}`, { params: { days } });
  return res.data;
}

/** Fetch alerts */
export async function fetchAlerts(page = 1, severity?: string, resolved?: boolean) {
  const params = { page, ...(severity && { severity }), ...(resolved !== undefined && { resolved }) };
  const res = await api.get<ApiResponse<Alert[]>>('/api/alerts', { params });
  return res.data;
}

/** Resolve an alert */
export async function resolveAlert(id: number) {
  const res = await api.put<ApiResponse<Alert>>(`/api/alerts/${id}/resolve`);
  return res.data;
}

/** Delete an alert */
export async function deleteAlert(id: number) {
  const res = await api.delete(`/api/alerts/${id}`);
  return res.data;
}

/** Fetch competitors */
export async function fetchCompetitors() {
  const res = await api.get<ApiResponse<Competitor[]>>('/api/competitors');
  return res.data;
}

export default api;
