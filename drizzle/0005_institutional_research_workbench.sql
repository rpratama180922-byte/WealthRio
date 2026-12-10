-- Phase 5: WealthRio Institutional Research Workbench Tables
-- Additive idempotent PostgreSQL migration preserving Phases 1-4 & Data Intelligence Center.

CREATE TABLE IF NOT EXISTS research_workspaces (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  asset_id uuid REFERENCES assets(id) ON DELETE SET NULL,
  symbol text NOT NULL,
  company_name text NOT NULL,
  exchange_code text NOT NULL DEFAULT 'IDX',
  sector_name text NOT NULL DEFAULT 'Lainnya',
  research_status text NOT NULL DEFAULT 'IN_PROGRESS',
  conviction text NOT NULL DEFAULT 'MEDIUM',
  rating text NOT NULL DEFAULT 'HOLD',
  target_price numeric(20,4),
  last_price numeric(20,4),
  data_quality_status text NOT NULL DEFAULT 'VALID',
  data_freshness_label text NOT NULL DEFAULT 'RECENTLY_UPDATED',
  active_version integer NOT NULL DEFAULT 1,
  last_run_at timestamptz NOT NULL DEFAULT now(),
  metadata_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, symbol)
);
CREATE INDEX IF NOT EXISTS research_workspaces_user_status_idx ON research_workspaces(user_id, research_status);

CREATE TABLE IF NOT EXISTS research_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES research_workspaces(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  symbol text NOT NULL,
  section_key text NOT NULL,
  title text NOT NULL,
  status text NOT NULL DEFAULT 'DRAFT',
  summary text NOT NULL DEFAULT '',
  content_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  evidence_count integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, section_key)
);

CREATE TABLE IF NOT EXISTS company_research_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES research_workspaces(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  symbol text NOT NULL,
  snapshot_code text NOT NULL,
  as_of_date date NOT NULL,
  market_cap_idr numeric(26,2),
  last_price numeric(20,4),
  change_pct numeric(10,4),
  workflow_steps_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  governed_meta_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  summary_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  missing_data_warnings_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS company_research_snaps_ws_idx ON company_research_snapshots(workspace_id, created_at);

CREATE TABLE IF NOT EXISTS business_model_assessments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL UNIQUE REFERENCES research_workspaces(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  symbol text NOT NULL,
  products_services_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  revenue_model text NOT NULL,
  cost_structure text NOT NULL,
  customer_segments_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  geographic_exposure_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  distribution_channels_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  supplier_dependencies text NOT NULL,
  competitive_positioning text NOT NULL,
  business_cycle text NOT NULL DEFAULT 'SECULAR_GROWTH',
  revenue_concentration_note text NOT NULL,
  narrative_summary text NOT NULL,
  evidence_category text NOT NULL DEFAULT 'ANALYST_ASSUMPTION',
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS business_model_assess_sym_idx ON business_model_assessments(user_id, symbol);

CREATE TABLE IF NOT EXISTS segment_analysis (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES research_workspaces(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  symbol text NOT NULL,
  segment_type text NOT NULL DEFAULT 'BUSINESS',
  segment_name text NOT NULL,
  fiscal_year integer NOT NULL,
  revenue_amount numeric(24,2),
  revenue_share_pct numeric(8,2) NOT NULL,
  yoy_growth_pct numeric(10,2),
  operating_margin_pct numeric(10,2),
  capital_allocation_amount numeric(24,2),
  forecast_growth_pct numeric(10,2),
  source_ref text NOT NULL DEFAULT 'IDX_ANNUAL_REPORT',
  data_status text NOT NULL DEFAULT 'REPORTED',
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS segment_analysis_ws_yr_idx ON segment_analysis(workspace_id, fiscal_year);

CREATE TABLE IF NOT EXISTS fundamental_scores (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES research_workspaces(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  symbol text NOT NULL,
  total_score numeric(6,2) NOT NULL,
  rating_label text NOT NULL,
  weights_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  dimensions_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  piotroski_f_score integer,
  altman_z_score numeric(8,2),
  beneish_m_score numeric(8,2),
  sloan_accrual numeric(8,4),
  missing_data_warnings_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  calculated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS fundamental_scores_ws_idx ON fundamental_scores(workspace_id, calculated_at);

CREATE TABLE IF NOT EXISTS valuation_model_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES research_workspaces(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  symbol text NOT NULL,
  run_code text NOT NULL,
  model_family text NOT NULL DEFAULT 'MULTI_MODEL_SUITE',
  assumptions_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  football_field_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  models_output_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  sensitivity_matrix_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  weighted_fair_value numeric(20,4),
  upside_pct numeric(10,2),
  data_source_meta_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_by text NOT NULL DEFAULT 'analyst',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS valuation_model_runs_ws_idx ON valuation_model_runs(workspace_id, created_at);

CREATE TABLE IF NOT EXISTS thesis_evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES research_workspaces(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  symbol text NOT NULL,
  claim text NOT NULL,
  source text NOT NULL,
  publication_date date NOT NULL,
  data_period text NOT NULL,
  reference_page text NOT NULL DEFAULT '—',
  evidence_category text NOT NULL DEFAULT 'VERIFIED_FACT',
  confidence text NOT NULL DEFAULT 'HIGH',
  verification_status text NOT NULL DEFAULT 'VERIFIED',
  linked_section_key text NOT NULL DEFAULT 'thesis',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS thesis_evidence_ws_idx ON thesis_evidence(workspace_id, verification_status);

CREATE TABLE IF NOT EXISTS thesis_risks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES research_workspaces(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  symbol text NOT NULL,
  risk_title text NOT NULL,
  risk_category text NOT NULL DEFAULT 'COMPETITIVE',
  probability text NOT NULL DEFAULT 'MEDIUM',
  impact text NOT NULL DEFAULT 'HIGH',
  early_warning_indicator text NOT NULL,
  mitigation_plan text NOT NULL,
  status text NOT NULL DEFAULT 'ACTIVE',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS thesis_risks_ws_idx ON thesis_risks(workspace_id, status);

CREATE TABLE IF NOT EXISTS catalyst_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES research_workspaces(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  symbol text NOT NULL,
  title text NOT NULL,
  catalyst_type text NOT NULL DEFAULT 'EARNINGS',
  expected_window text NOT NULL,
  direction text NOT NULL DEFAULT 'POSITIVE',
  probability_pct integer NOT NULL DEFAULT 60,
  expected_impact_summary text NOT NULL,
  status text NOT NULL DEFAULT 'UPCOMING',
  source_ref text NOT NULL DEFAULT 'IDX_DISCLOSURE',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS catalyst_records_ws_idx ON catalyst_records(workspace_id, status);

CREATE TABLE IF NOT EXISTS research_debates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES research_workspaces(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  symbol text NOT NULL,
  bull_case_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  bear_case_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  adjudicator_verdict_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  unsupported_claims_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  unresolved_disagreements_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  invalidation_triggers_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  consensus_conviction text NOT NULL DEFAULT 'MEDIUM',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS research_debates_ws_idx ON research_debates(workspace_id, created_at);

CREATE TABLE IF NOT EXISTS research_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES research_workspaces(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  symbol text NOT NULL,
  version_number integer NOT NULL,
  version_tag text NOT NULL,
  research_status text NOT NULL DEFAULT 'UNDER_REVIEW',
  snapshot_hash text NOT NULL,
  thesis_summary text NOT NULL,
  valuation_fair_value numeric(20,4),
  assumptions_diff_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  valuation_change_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  thesis_change_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  full_snapshot_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  approval_status text NOT NULL DEFAULT 'DRAFT',
  approved_by text,
  approved_at timestamptz,
  handoff_decision_id uuid,
  created_by text NOT NULL DEFAULT 'analyst',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (workspace_id, version_number)
);
CREATE INDEX IF NOT EXISTS research_versions_sym_idx ON research_versions(user_id, symbol);

CREATE TABLE IF NOT EXISTS analyst_report_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  workspace_id uuid NOT NULL REFERENCES research_workspaces(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  symbol text NOT NULL,
  report_title text NOT NULL,
  version_number integer NOT NULL DEFAULT 1,
  format text NOT NULL DEFAULT 'JSON',
  report_payload_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  warnings_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  markdown_content text NOT NULL DEFAULT '',
  created_by text NOT NULL DEFAULT 'analyst',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS analyst_report_versions_ws_idx ON analyst_report_versions(workspace_id, created_at);
