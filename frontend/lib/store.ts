import { create } from 'zustand';
import type { Alert, DashboardKPIs, RiskSku } from './api';

interface AppState {
  // Dashboard
  kpis: DashboardKPIs | null;
  setKpis: (kpis: DashboardKPIs) => void;

  // Alerts
  alerts: Alert[];
  setAlerts: (alerts: Alert[]) => void;
  resolveAlertLocal: (id: number) => void;
  removeAlertLocal: (id: number) => void;

  // Risk SKUs
  riskSkus: RiskSku[];
  setRiskSkus: (skus: RiskSku[]) => void;

  // UI state
  sidebarOpen: boolean;
  toggleSidebar: () => void;
}

/** Global Zustand store */
export const useStore = create<AppState>((set) => ({
  kpis: null,
  setKpis: (kpis) => set({ kpis }),

  alerts: [],
  setAlerts: (alerts) => set({ alerts }),
  resolveAlertLocal: (id) =>
    set((state) => ({
      alerts: state.alerts.map((a) =>
        a.id === id ? { ...a, resolved_at: new Date().toISOString() } : a
      ),
    })),
  removeAlertLocal: (id) =>
    set((state) => ({ alerts: state.alerts.filter((a) => a.id !== id) })),

  riskSkus: [],
  setRiskSkus: (skus) => set({ riskSkus: skus }),

  sidebarOpen: true,
  toggleSidebar: () => set((state) => ({ sidebarOpen: !state.sidebarOpen })),
}));
