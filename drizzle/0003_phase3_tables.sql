-- Phase 3 Institutional Investment Decision Intelligence Tables
-- Safe, idempotent additive migration preserving all Phase 1 & Phase 2 tables.

CREATE TABLE IF NOT EXISTS digital_twins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  name text NOT NULL,
  current_version integer NOT NULL DEFAULT 1,
  validation_status text NOT NULL DEFAULT 'VERIFIED',
  source_refs_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  assumptions_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  model_refs_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  state_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_synced_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS digital_twins_user_type_entity_idx ON digital_twins(user_id, entity_type, entity_id);
CREATE INDEX IF NOT EXISTS digital_twins_user_idx ON digital_twins(user_id);

CREATE TABLE IF NOT EXISTS digital_twin_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  twin_id uuid NOT NULL REFERENCES digital_twins(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  version integer NOT NULL,
  data_hash text NOT NULL,
  state_json jsonb NOT NULL,
  assumptions_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  source_refs_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_by text NOT NULL DEFAULT 'system',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS digital_twin_snaps_twin_ver_idx ON digital_twin_snapshots(twin_id, version);
CREATE INDEX IF NOT EXISTS digital_twin_snaps_user_idx ON digital_twin_snapshots(user_id);

CREATE TABLE IF NOT EXISTS digital_twin_scenarios (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  twin_id uuid NOT NULL REFERENCES digital_twins(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scenario_type text NOT NULL,
  case_kind text NOT NULL DEFAULT 'USER_DEFINED',
  name text NOT NULL,
  estimation_mode text NOT NULL DEFAULT 'DETERMINISTIC',
  version text NOT NULL DEFAULT 'dt-sim-3.0.0',
  shocks_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  outputs_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  validation_meta_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS digital_twin_scenarios_user_twin_idx ON digital_twin_scenarios(user_id, twin_id);

CREATE TABLE IF NOT EXISTS knowledge_nodes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  node_key text NOT NULL,
  node_type text NOT NULL,
  label text NOT NULL,
  entity_id text,
  metadata_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS knowledge_nodes_user_key_idx ON knowledge_nodes(user_id, node_key);

CREATE TABLE IF NOT EXISTS knowledge_edges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  edge_key text NOT NULL,
  source_node_key text NOT NULL,
  target_node_key text NOT NULL,
  relation_type text NOT NULL,
  weight numeric(12,4) NOT NULL DEFAULT 1.0000,
  confidence numeric(6,4) NOT NULL DEFAULT 0.8500,
  source_ref text NOT NULL,
  evidence text NOT NULL,
  valid_from date NOT NULL DEFAULT '2020-01-01',
  valid_to date,
  status text NOT NULL DEFAULT 'ACTIVE',
  verification_status text NOT NULL DEFAULT 'VERIFIED',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS knowledge_edges_user_key_idx ON knowledge_edges(user_id, edge_key);
CREATE INDEX IF NOT EXISTS knowledge_edges_src_tgt_idx ON knowledge_edges(source_node_key, target_node_key);

CREATE TABLE IF NOT EXISTS research_workflows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  objective text NOT NULL,
  template_code text,
  input_entities_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  agent_sequence_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  tools_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  output_format text NOT NULL DEFAULT 'INSTITUTIONAL_MEMO_ID',
  approval_required boolean NOT NULL DEFAULT true,
  is_template boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS research_workflows_user_idx ON research_workflows(user_id);

CREATE TABLE IF NOT EXISTS research_executions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  workflow_id uuid REFERENCES research_workflows(id) ON DELETE SET NULL,
  symbol text NOT NULL,
  objective text NOT NULL,
  provider text NOT NULL,
  model_id text NOT NULL,
  prompt_version text NOT NULL DEFAULT 'research-v3.0',
  tools_called_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  sources_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  calculations_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  output_markdown text NOT NULL,
  sections_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  validation_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  confidence_label text NOT NULL DEFAULT 'SEDANG',
  confidence_basis_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  audit_meta_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'COMPLETED',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS research_executions_user_sym_idx ON research_executions(user_id, symbol, created_at);

CREATE TABLE IF NOT EXISTS investment_decisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  portfolio_id uuid REFERENCES portfolios(id) ON DELETE SET NULL,
  symbol text NOT NULL,
  decision_type text NOT NULL,
  alternative_chosen text NOT NULL,
  status text NOT NULL DEFAULT 'DRAFT',
  horizon text NOT NULL DEFAULT '3M',
  review_date date,
  entry_price numeric(20,4),
  target_price numeric(20,4),
  expected_return_pct numeric(10,4) NOT NULL DEFAULT 15.0000,
  expected_downside_pct numeric(10,4) NOT NULL DEFAULT -10.0000,
  confidence_level text NOT NULL DEFAULT 'MEDIUM',
  confidence_pct integer NOT NULL DEFAULT 70,
  thesis_statement text NOT NULL,
  evidence_framework_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  assumptions_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  initial_snapshot_json jsonb NOT NULL,
  attribution_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  scorecard_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  outcome_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  approval_status text NOT NULL DEFAULT 'PENDING',
  decided_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS investment_decisions_user_sym_idx ON investment_decisions(user_id, symbol, status);

CREATE TABLE IF NOT EXISTS decision_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  decision_id uuid NOT NULL REFERENCES investment_decisions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  revision_type text NOT NULL,
  from_status text,
  to_status text,
  payload_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  note text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS decision_revisions_decision_idx ON decision_revisions(decision_id, created_at);

CREATE TABLE IF NOT EXISTS surveillance_thresholds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category text NOT NULL,
  metric_code text NOT NULL,
  metric_label text NOT NULL,
  moderate_threshold numeric(16,4) NOT NULL,
  high_threshold numeric(16,4) NOT NULL,
  critical_threshold numeric(16,4) NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  notes text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS surveillance_thresh_user_metric_idx ON surveillance_thresholds(user_id, metric_code);

CREATE TABLE IF NOT EXISTS surveillance_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category text NOT NULL,
  entity_symbol text NOT NULL,
  metric_code text NOT NULL,
  current_value numeric(16,4) NOT NULL,
  baseline_value numeric(16,4),
  threshold_value numeric(16,4) NOT NULL,
  severity text NOT NULL,
  detection_method text NOT NULL,
  source_ref text NOT NULL,
  model_version text NOT NULL DEFAULT 'surv-v3.0',
  explanation text NOT NULL,
  recommended_investigation text NOT NULL,
  status text NOT NULL DEFAULT 'OPEN',
  assigned_to text,
  false_positive boolean NOT NULL DEFAULT false,
  notes_history_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  acknowledged_at timestamptz,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS surveillance_alerts_user_status_idx ON surveillance_alerts(user_id, status, severity);

CREATE TABLE IF NOT EXISTS model_registry_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  model_id text NOT NULL,
  name text NOT NULL,
  category text NOT NULL,
  owner text NOT NULL,
  purpose text NOT NULL,
  methodology text NOT NULL,
  version text NOT NULL,
  code_ref text NOT NULL,
  lifecycle_status text NOT NULL DEFAULT 'PRODUCTION',
  risk_class text NOT NULL DEFAULT 'TIER_2_MODERATE',
  validation_status text NOT NULL DEFAULT 'VALIDATED',
  approval_status text NOT NULL DEFAULT 'APPROVED',
  model_card_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  validation_history_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  monitoring_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  change_log_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  last_review_date date,
  next_review_date date,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS model_registry_user_model_idx ON model_registry_entries(user_id, model_id);

CREATE TABLE IF NOT EXISTS institutional_report_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  report_type text NOT NULL,
  title text NOT NULL,
  symbol text,
  portfolio_id uuid REFERENCES portfolios(id) ON DELETE SET NULL,
  format text NOT NULL DEFAULT 'JSON',
  config_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  report_payload_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  warnings_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  source_snapshot_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS inst_report_runs_user_idx ON institutional_report_runs(user_id, created_at);

CREATE TABLE IF NOT EXISTS learning_feedback_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_type text NOT NULL,
  decision_id uuid REFERENCES investment_decisions(id) ON DELETE SET NULL,
  model_id text,
  entity_symbol text NOT NULL,
  error_category text NOT NULL,
  forecast_summary text NOT NULL,
  actual_summary text NOT NULL,
  root_cause_note text NOT NULL,
  recommended_action text NOT NULL,
  target_area text NOT NULL DEFAULT 'RESEARCH_CHECKLIST',
  approval_status text NOT NULL DEFAULT 'PENDING_REVIEW',
  approved_by text,
  approved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS learning_feedback_user_status_idx ON learning_feedback_items(user_id, approval_status);

CREATE TABLE IF NOT EXISTS intelligence_pipeline_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  trigger_event_type text NOT NULL,
  entity_symbol text NOT NULL,
  steps_json jsonb NOT NULL DEFAULT '[]'::jsonb,
  summary_json jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'COMPLETED',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS intel_pipeline_runs_user_idx ON intelligence_pipeline_runs(user_id, created_at);
