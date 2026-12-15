export interface ApiMeta {
  as_of_date: string;
  dataset_provenance: string;
  model_version: string;
  threshold: number;
  available_dates: string[];
}

export interface DriveSummary {
  serial: string;
  model: string;
  capacity: string;
  age_days: number | null;
  risk: number | null;
  status: 'high' | 'elevated' | 'normal';
  main_signal: string;
}

export interface FleetResponse {
  date: string;
  total_scored: number;
  above_threshold: number;
  threshold: number;
  page: number;
  page_size: number;
  total_pages: number;
  drives: DriveSummary[];
}

export interface FleetTrendPoint {
  quarter: string;
  count: number;
  threshold: number;
}

export interface DriveTelemetryPoint {
  date: string;
  smart_5_raw: number | null;
  smart_9_raw: number | null;
  smart_187_raw: number | null;
  smart_194_raw: number | null;
  smart_197_raw: number | null;
}

export interface FeatureAttribution {
  feature: string;
  name: string;
  impact: number;
  value: number | string | null;
}

export interface DriveDetail {
  serial: string;
  model: string;
  capacity: string;
  status: 'high' | 'elevated' | 'normal';
  risk: number | null;
  survival_window_days: [number, number] | null;
  confidence: number | null;
  narrative: string;
  recommended_action: string;
  history: DriveTelemetryPoint[];
  attributions: FeatureAttribution[];
}

export interface AnalyzeRequest {
  model?: string;
  capacity_bytes?: number;
  smart_5_raw?: number;
  smart_9_raw?: number;
  smart_187_raw?: number;
  smart_188_raw?: number;
  smart_194_raw?: number;
  smart_197_raw?: number;
  smart_198_raw?: number;
  smart_199_raw?: number;
}

export interface BrandStat {
  brand: string;
  total_drives: number;
  critical_drives: number;
  avg_risk_pct: number;
}

export interface FleetStatsResponse {
  as_of_date: string;
  total_drives: number;
  critical_drives: number;
  warning_drives: number;
  healthy_drives: number;
  threshold: number;
  brands: BrandStat[];
}

export interface PresetDrive {
  id: string;
  label: string;
  description: string;
  serial: string;
  model: string;
  capacity_bytes: number;
  smart_5_raw: number;
  smart_9_raw: number;
  smart_187_raw?: number | null;
  smart_188_raw?: number | null;
  smart_194_raw: number;
  smart_197_raw: number;
  expected_status: string;
}

export interface AnalyzeResponse {
  risk: number;
  status: 'high' | 'elevated' | 'normal';
  survival_window_days?: [number, number] | null;
  confidence?: number | null;
  main_signal: string;
  recommended_action: string;
  attributions: FeatureAttribution[];
  reliability_note: boolean;
  reliability_message?: string;
}

export interface ModelMetricsResponse {
  train_period: string;
  test_period: string;
  total_test_drives: number;
  auc_pr: number | null;
  recall_at_threshold: number | null;
  precision_at_threshold: number | null;
  false_discovery_rate: number | null;
  pr_curve: Array<{ recall: number; precision: number; threshold: number }>;
  confusion_matrix: {
    tp: number;
    fp: number;
    tn: number;
    fn: number;
  };
  baselines: {
    rule_heuristic: {
      precision: number | null;
      recall: number | null;
      f1: number | null;
    };
    logistic_regression: {
      auc_pr: number | null;
      precision: number | null;
      recall: number | null;
    };
    lightgbm: {
      auc_pr: number | null;
      precision: number | null;
      recall: number | null;
    };
  };
  per_family: Array<{
    family: string;
    drives: number;
    failures: number;
    recall: number | null;
    precision: number | null;
  }>;
  cost_curve: Array<{
    cost_ratio: number;
    optimal_threshold: number;
    total_cost: number;
  }>;
  lead_time_median_days?: number;
  detection_rate_pct?: number;
}

export interface DriftDistribution {
  bins: string[];
  period_a_counts: number[];
  period_b_counts: number[];
}

export interface DriftResponse {
  period_a: string;
  period_b: string;
  period_a_count: number;
  period_b_count: number;
  max_psi: number;
  max_psi_feature: string;
  drift_status: string;
  features: Array<{
    name: string;
    feature: string;
    psi: number;
    status: 'low' | 'moderate' | 'high';
    distribution: DriftDistribution;
  }>;
}

