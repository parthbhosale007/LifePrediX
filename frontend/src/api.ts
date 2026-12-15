import {
  ApiMeta,
  FleetResponse,
  FleetStatsResponse,
  FleetTrendPoint,
  DriveDetail,
  AnalyzeRequest,
  AnalyzeResponse,
  PresetDrive,
  ModelMetricsResponse,
  DriftResponse,
} from './types';

const API_BASE = 'http://localhost:8001/api';

async function fetchJson<T>(url: string, options?: RequestInit): Promise<T | null> {
  try {
    const res = await fetch(url, options);
    if (!res.ok) {
      console.warn(`[API] ${url} returned HTTP ${res.status}`);
      return null;
    }
    return await res.json();
  } catch (err) {
    console.warn(`[API] Connection failed for ${url}:`, err);
    return null;
  }
}

export const api = {
  async getMeta(): Promise<ApiMeta | null> {
    return fetchJson<ApiMeta>(`${API_BASE}/meta`);
  },

  async getFleetStats(): Promise<FleetStatsResponse | null> {
    return fetchJson<FleetStatsResponse>(`${API_BASE}/fleet/stats`);
  },

  async getFleet(params?: {
    date?: string;
    search?: string;
    status?: string;
    model?: string;
    capacity?: string;
    threshold?: number;
    sort?: string;
    page?: number;
  }): Promise<FleetResponse | null> {
    const query = new URLSearchParams();
    if (params?.date) query.set('date', params.date);
    if (params?.search) query.set('search', params.search);
    if (params?.status) query.set('status', params.status);
    if (params?.model) query.set('model', params.model);
    if (params?.capacity) query.set('capacity', params.capacity);
    if (params?.threshold !== undefined) query.set('threshold', params.threshold.toString());
    if (params?.sort) query.set('sort', params.sort);
    if (params?.page) query.set('page', params.page.toString());
    return fetchJson<FleetResponse>(`${API_BASE}/fleet?${query.toString()}`);
  },

  async getFleetTrend(): Promise<FleetTrendPoint[] | null> {
    return fetchJson<FleetTrendPoint[]>(`${API_BASE}/fleet/trend`);
  },

  async getDrive(serial: string, date?: string): Promise<DriveDetail | null> {
    const query = date ? `?date=${encodeURIComponent(date)}` : '';
    return fetchJson<DriveDetail>(`${API_BASE}/drives/${encodeURIComponent(serial)}${query}`);
  },

  async analyze(data: AnalyzeRequest): Promise<AnalyzeResponse | null> {
    return fetchJson<AnalyzeResponse>(`${API_BASE}/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    });
  },

  async getAnalyzePresets(): Promise<PresetDrive[] | null> {
    return fetchJson<PresetDrive[]>(`${API_BASE}/analyze/presets`);
  },

  async getModelMetrics(trainEnd?: string, testStart?: string): Promise<ModelMetricsResponse | null> {
    const query = new URLSearchParams();
    if (trainEnd) query.set('train_end', trainEnd);
    if (testStart) query.set('test_start', testStart);
    return fetchJson<ModelMetricsResponse>(`${API_BASE}/model/metrics?${query.toString()}`);
  },

  async getDrift(periodA?: string, periodB?: string): Promise<DriftResponse | null> {
    const query = new URLSearchParams();
    if (periodA) query.set('period_a', periodA);
    if (periodB) query.set('period_b', periodB);
    return fetchJson<DriftResponse>(`${API_BASE}/drift?${query.toString()}`);
  },
};

