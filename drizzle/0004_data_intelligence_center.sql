-- Phase 4: WealthRio Institutional Data Intelligence Center Tables
-- Additive idempotent PostgreSQL migration preserving all Phase 1, 2 & 3 tables.

CREATE TABLE IF NOT EXISTS data_sources (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source_code text NOT NULL UNIQUE,
  provider_name text NOT NULL,
  category text NOT NULL,
  integration_type text NOT NULL,
  endpoint_config jsonb NOT NULL DEFAULT '{}'::jsonb,
  auth_method text NOT NULL DEFAULT 'NONE',
  coverage_scope text NOT NULL DEFAULT 'IDX Equities & Indices',
  historical_from_date date DEFAULT '2020-01-01',
  update_frequency text NOT NULL DEFAULT 'DAILY_EOD',
  reliability_score numeric(5,2) NOT NULL DEFAULT 98.50,
  priority_order integer NOT NULL DEFAULT 1,
  fallback_source_code text,
  last_sync_at timestamptz,
  connection_status text NOT NULL DEFAULT 'ACTIVE',
  error_history_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  license_restrictions text NOT NULL DEFAULT 'Internal Research & Portfolio Use Only',
  is_enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS data_sources_category_idx ON data_sources(category, priority_order);

CREATE TABLE IF NOT EXISTS dataset_registry (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dataset_code text NOT NULL UNIQUE,
  name text NOT NULL,
  category text NOT NULL,
  canonical_table text NOT NULL,
  primary_source_code text NOT NULL,
  current_version integer NOT NULL DEFAULT 1,
  quality_status text NOT NULL DEFAULT 'VALID',
  freshness_status text NOT NULL DEFAULT 'RECENTLY_UPDATED',
  freshness_threshold_minutes integer NOT NULL DEFAULT 1440,
  record_count integer NOT NULL DEFAULT 0,
  quarantined_count integer NOT NULL DEFAULT 0,
  pit_enabled boolean NOT NULL DEFAULT true,
  consuming_modules_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  metadata_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_updated_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS dataset_registry_cat_idx ON dataset_registry(category, quality_status);

CREATE TABLE IF NOT EXISTS dataset_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dataset_id uuid NOT NULL REFERENCES dataset_registry(id) ON DELETE CASCADE,
  dataset_code text NOT NULL,
  version_number integer NOT NULL,
  version_tag text NOT NULL,
  schema_hash text NOT NULL,
  data_hash text NOT NULL,
  record_count integer NOT NULL DEFAULT 0,
  quality_score numeric(5,2) NOT NULL DEFAULT 100.00,
  source_refs_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_by text NOT NULL DEFAULT 'system',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS dataset_versions_ds_ver_idx ON dataset_versions(dataset_id, version_number);

CREATE TABLE IF NOT EXISTS data_ingestion_jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  job_code text NOT NULL,
  source_code text NOT NULL,
  dataset_code text NOT NULL,
  job_mode text NOT NULL DEFAULT 'SYNC',
  status text NOT NULL DEFAULT 'COMPLETED',
  records_total integer NOT NULL DEFAULT 0,
  records_valid integer NOT NULL DEFAULT 0,
  records_warning integer NOT NULL DEFAULT 0,
  records_quarantined integer NOT NULL DEFAULT 0,
  records_rejected integer NOT NULL DEFAULT 0,
  duration_ms integer NOT NULL DEFAULT 0,
  payload_hash text,
  diagnostics_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz
);
CREATE INDEX IF NOT EXISTS data_ingestion_jobs_ds_idx ON data_ingestion_jobs(dataset_code, started_at);

CREATE TABLE IF NOT EXISTS data_quality_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_code text NOT NULL UNIQUE,
  name text NOT NULL,
  category text NOT NULL,
  severity text NOT NULL DEFAULT 'CRITICAL',
  action_on_fail text NOT NULL DEFAULT 'QUARANTINE',
  threshold_config_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  description text NOT NULL,
  is_enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS data_quality_rules_cat_idx ON data_quality_rules(category, is_enabled);

CREATE TABLE IF NOT EXISTS data_quality_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_code text NOT NULL,
  dataset_code text NOT NULL,
  entity_key text NOT NULL,
  record_date text,
  status text NOT NULL,
  severity text NOT NULL DEFAULT 'WARNING',
  details text NOT NULL,
  raw_payload_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  resolution_status text NOT NULL DEFAULT 'OPEN',
  resolved_by text,
  resolved_at timestamptz,
  detected_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS data_quality_results_ds_stat_idx ON data_quality_results(dataset_code, status, resolution_status);

CREATE TABLE IF NOT EXISTS data_reconciliation_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  run_code text NOT NULL,
  dataset_code text NOT NULL,
  source_a text NOT NULL,
  source_b text NOT NULL,
  total_compared integer NOT NULL DEFAULT 0,
  matched_count integer NOT NULL DEFAULT 0,
  discrepancy_count integer NOT NULL DEFAULT 0,
  max_deviation_pct numeric(10,4) NOT NULL DEFAULT 0.0000,
  status text NOT NULL DEFAULT 'MATCHED',
  discrepancies_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  executed_by text NOT NULL DEFAULT 'system',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS data_recon_runs_ds_idx ON data_reconciliation_runs(dataset_code, created_at);

CREATE TABLE IF NOT EXISTS data_point_in_time_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dataset_code text NOT NULL,
  entity_key text NOT NULL,
  period_key text NOT NULL,
  metric_scope text NOT NULL DEFAULT 'FUNDAMENTAL_STATEMENT',
  effective_date date NOT NULL,
  publication_date date NOT NULL,
  available_at timestamptz NOT NULL,
  ingestion_timestamp timestamptz NOT NULL DEFAULT now(),
  revision_timestamp timestamptz NOT NULL DEFAULT now(),
  version integer NOT NULL DEFAULT 1,
  is_latest_revision boolean NOT NULL DEFAULT true,
  is_restated boolean NOT NULL DEFAULT false,
  source_code text NOT NULL,
  lineage_id text NOT NULL,
  payload_json jsonb NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS data_pit_ds_entity_period_ver_idx ON data_point_in_time_versions(dataset_code, entity_key, period_key, version);
CREATE INDEX IF NOT EXISTS data_pit_avail_idx ON data_point_in_time_versions(dataset_code, entity_key, available_at);

CREATE TABLE IF NOT EXISTS data_revision_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dataset_code text NOT NULL,
  entity_key text NOT NULL,
  period_key text NOT NULL,
  field_name text NOT NULL,
  previous_value text,
  new_value text,
  revision_type text NOT NULL,
  revision_reason text NOT NULL,
  version integer NOT NULL DEFAULT 1,
  changed_by text NOT NULL DEFAULT 'system',
  effective_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS data_rev_hist_ds_entity_idx ON data_revision_history(dataset_code, entity_key, created_at);

CREATE TABLE IF NOT EXISTS data_lineage_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lineage_code text NOT NULL UNIQUE,
  dataset_code text NOT NULL,
  entity_key text NOT NULL,
  source_code text NOT NULL,
  ingestion_job_id text,
  normalization_stage text NOT NULL DEFAULT 'CANONICAL_SCHEMA_V1',
  validation_status text NOT NULL DEFAULT 'VALID',
  adjustment_version text NOT NULL DEFAULT 'UNADJUSTED_OR_RAW',
  canonical_target text NOT NULL,
  consuming_modules_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  data_hash text NOT NULL,
  lineage_chain_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS data_lineage_ds_entity_idx ON data_lineage_records(dataset_code, entity_key, created_at);

CREATE TABLE IF NOT EXISTS corporate_action_adjustments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_id uuid REFERENCES assets(id) ON DELETE SET NULL,
  symbol text NOT NULL,
  action_type text NOT NULL,
  effective_date date NOT NULL,
  ex_date date,
  ratio_factor numeric(16,8) NOT NULL,
  adjustment_factor numeric(16,8) NOT NULL,
  cumulative_factor numeric(16,8) NOT NULL,
  raw_reference_price numeric(20,4),
  adjusted_reference_price numeric(20,4),
  version integer NOT NULL DEFAULT 1,
  status text NOT NULL DEFAULT 'APPLIED',
  formula_notes text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS corp_action_adj_sym_date_idx ON corporate_action_adjustments(symbol, effective_date);

CREATE TABLE IF NOT EXISTS data_access_policies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  policy_code text NOT NULL UNIQUE,
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  role_name text NOT NULL,
  dataset_code text NOT NULL,
  allowed_scopes_json jsonb NOT NULL DEFAULT '["READ"]'::jsonb,
  pii_masking_enabled boolean NOT NULL DEFAULT true,
  require_strict_audit boolean NOT NULL DEFAULT true,
  is_active boolean NOT NULL DEFAULT true,
  updated_by text NOT NULL DEFAULT 'system',
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS data_access_policies_role_ds_idx ON data_access_policies(role_name, dataset_code);

CREATE TABLE IF NOT EXISTS backup_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  backup_code text NOT NULL UNIQUE,
  storage_backend text NOT NULL,
  backup_format text NOT NULL,
  scope_tables_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  row_count integer NOT NULL DEFAULT 0,
  size_bytes integer NOT NULL DEFAULT 0,
  checksum_sha256 text NOT NULL,
  file_path text NOT NULL,
  status text NOT NULL DEFAULT 'COMPLETED',
  notes text,
  created_by text NOT NULL DEFAULT 'system',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS backup_records_created_idx ON backup_records(created_at);

CREATE TABLE IF NOT EXISTS recovery_test_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  backup_id uuid NOT NULL REFERENCES backup_records(id) ON DELETE CASCADE,
  backup_code text NOT NULL,
  test_mode text NOT NULL DEFAULT 'CHECKSUM_AND_SCHEMA_VERIFY',
  tables_verified integer NOT NULL DEFAULT 0,
  rows_verified integer NOT NULL DEFAULT 0,
  checksum_matched boolean NOT NULL DEFAULT false,
  schema_matched boolean NOT NULL DEFAULT false,
  rto_ms integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'PASSED',
  findings_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  executed_by text NOT NULL DEFAULT 'system',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS recovery_test_records_backup_idx ON recovery_test_records(backup_id, created_at);
