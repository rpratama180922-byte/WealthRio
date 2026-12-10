import {
  pgTable,
  uuid,
  text,
  numeric,
  integer,
  boolean,
  timestamp,
  date,
  jsonb,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';

// ============================================================================
// 1. USER & SETTINGS
// ============================================================================

export const users = pgTable('users', {
  id: uuid('id').defaultRandom().primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  role: text('role').notNull().default('owner'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const userSettings = pgTable('user_settings', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  baseCurrency: text('base_currency').notNull().default('IDR'),
  costBasisMethod: text('cost_basis_method').notNull().default('AVG_COST'), // AVG_COST | FIFO
  allowShortPositions: boolean('allow_short_positions').notNull().default(false),
  defaultBuyFeePct: numeric('default_buy_fee_pct', { precision: 10, scale: 6 }).notNull().default('0.001500'),
  defaultSellFeePct: numeric('default_sell_fee_pct', { precision: 10, scale: 6 }).notNull().default('0.002500'),
  dividendTaxPct: numeric('dividend_tax_pct', { precision: 10, scale: 6 }).notNull().default('0.100000'),
  riskMaxVolatilityPct: numeric('risk_max_volatility_pct', { precision: 10, scale: 4 }).notNull().default('25.0000'),
  riskMaxSingleStockPct: numeric('risk_max_single_stock_pct', { precision: 10, scale: 4 }).notNull().default('25.0000'),
  riskMaxSectorPct: numeric('risk_max_sector_pct', { precision: 10, scale: 4 }).notNull().default('40.0000'),
  riskMaxDrawdownPct: numeric('risk_max_drawdown_pct', { precision: 10, scale: 4 }).notNull().default('20.0000'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const userPreferences = pgTable('user_preferences', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  theme: text('theme').notNull().default('dark'),
  language: text('language').notNull().default('id'),
  dashboardLayout: jsonb('dashboard_layout').$type<Record<string, unknown>>().default({}),
  technicalConfigs: jsonb('technical_configs').$type<Record<string, unknown>>().default({}),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const userSecrets = pgTable(
  'user_secrets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    providerCode: text('provider_code').notNull(),
    encryptedPayload: text('encrypted_payload').notNull(),
    keyHint: text('key_hint'),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('user_secrets_user_provider_idx').on(t.userId, t.providerCode)]
);

// ============================================================================
// 2. MARKET MASTER DATA
// ============================================================================

export const exchanges = pgTable('exchanges', {
  id: uuid('id').defaultRandom().primaryKey(),
  code: text('code').notNull().unique(), // IDX
  name: text('name').notNull(),
  country: text('country').notNull().default('ID'),
  currency: text('currency').notNull().default('IDR'),
  timezone: text('timezone').notNull().default('Asia/Jakarta'),
  lotSize: integer('lot_size').notNull().default(100),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const sectors = pgTable('sectors', {
  id: uuid('id').defaultRandom().primaryKey(),
  code: text('code').notNull().unique(), // IDX-IC sector code
  name: text('name').notNull(),
  nameId: text('name_id').notNull(),
  description: text('description'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const industries = pgTable('industries', {
  id: uuid('id').defaultRandom().primaryKey(),
  sectorId: uuid('sector_id')
    .references(() => sectors.id, { onDelete: 'cascade' })
    .notNull(),
  code: text('code').notNull().unique(),
  name: text('name').notNull(),
  nameId: text('name_id').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const assets = pgTable(
  'assets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    exchangeId: uuid('exchange_id')
      .references(() => exchanges.id)
      .notNull(),
    sectorId: uuid('sector_id').references(() => sectors.id),
    industryId: uuid('industry_id').references(() => industries.id),
    symbol: text('symbol').notNull().unique(), // e.g., BBCA
    yahooSymbol: text('yahoo_symbol').notNull(), // e.g., BBCA.JK
    name: text('name').notNull(),
    assetType: text('asset_type').notNull().default('EQUITY'),
    board: text('board').notNull().default('MAIN'), // MAIN | DEVELOPMENT | ACCELERATION
    currency: text('currency').notNull().default('IDR'),
    lotSize: integer('lot_size').notNull().default(100),
    listingDate: date('listing_date'),
    delistingDate: date('delisting_date'),
    listingStatus: text('listing_status').notNull().default('ACTIVE'), // ACTIVE | SUSPENDED | DELISTED
    isSyariah: boolean('is_syariah').notNull().default(false),
    indicesMembership: jsonb('indices_membership').$type<string[]>().default([]),
    sharesOutstanding: numeric('shares_outstanding', { precision: 22, scale: 0 }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('assets_symbol_idx').on(t.symbol), index('assets_sector_idx').on(t.sectorId)]
);

export const assetIdentifiers = pgTable(
  'asset_identifiers',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    assetId: uuid('asset_id')
      .references(() => assets.id, { onDelete: 'cascade' })
      .notNull(),
    scheme: text('scheme').notNull(), // ISIN | YAHOO | IDX | BLOOMBERG
    value: text('value').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('asset_identifiers_scheme_val_idx').on(t.scheme, t.value)]
);

export const assetMetadata = pgTable('asset_metadata', {
  id: uuid('id').defaultRandom().primaryKey(),
  assetId: uuid('asset_id')
    .references(() => assets.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  website: text('website'),
  headquarters: text('headquarters'),
  employees: integer('employees'),
  extra: jsonb('extra').$type<Record<string, unknown>>().default({}),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const tradingCalendars = pgTable(
  'trading_calendars',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    exchangeId: uuid('exchange_id')
      .references(() => exchanges.id, { onDelete: 'cascade' })
      .notNull(),
    tradeDate: date('trade_date').notNull(),
    isOpen: boolean('is_open').notNull().default(true),
    sessionNote: text('session_note'),
  },
  (t) => [uniqueIndex('trading_calendars_exch_date_idx').on(t.exchangeId, t.tradeDate)]
);

// ============================================================================
// 3. PORTFOLIO MANAGEMENT
// ============================================================================

export const portfolios = pgTable(
  'portfolios',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    description: text('description'),
    strategyType: text('strategy_type').notNull().default('CORE'),
    baseCurrency: text('base_currency').notNull().default('IDR'),
    costBasisMethod: text('cost_basis_method').notNull().default('AVG_COST'),
    benchmarkSymbol: text('benchmark_symbol').notNull().default('^JKSE'),
    isDefault: boolean('is_default').notNull().default(false),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('portfolios_user_idx').on(t.userId)]
);

export const investmentAccounts = pgTable(
  'investment_accounts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    portfolioId: uuid('portfolio_id')
      .references(() => portfolios.id, { onDelete: 'cascade' })
      .notNull(),
    brokerName: text('broker_name').notNull(), // e.g., Stockbit, Mirae Asset, Mandiri Sekuritas, IPOT
    accountCode: text('account_code'),
    rdnBank: text('rdn_bank'), // BCA, Mandiri, BRI, BNI
    buyFeePct: numeric('buy_fee_pct', { precision: 10, scale: 6 }).notNull().default('0.001500'),
    sellFeePct: numeric('sell_fee_pct', { precision: 10, scale: 6 }).notNull().default('0.002500'),
    isSyariah: boolean('is_syariah').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('investment_accounts_portfolio_idx').on(t.portfolioId)]
);

export const portfolioAssets = pgTable(
  'portfolio_assets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    portfolioId: uuid('portfolio_id')
      .references(() => portfolios.id, { onDelete: 'cascade' })
      .notNull(),
    assetId: uuid('asset_id')
      .references(() => assets.id, { onDelete: 'cascade' })
      .notNull(),
    units: numeric('units', { precision: 20, scale: 4 }).notNull().default('0'),
    avgCost: numeric('avg_cost', { precision: 20, scale: 4 }).notNull().default('0'),
    realizedPnl: numeric('realized_pnl', { precision: 22, scale: 4 }).notNull().default('0'),
    dividendReceived: numeric('dividend_received', { precision: 22, scale: 4 }).notNull().default('0'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('portfolio_assets_port_asset_idx').on(t.portfolioId, t.assetId)]
);

export const transactions = pgTable(
  'transactions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    portfolioId: uuid('portfolio_id')
      .references(() => portfolios.id, { onDelete: 'cascade' })
      .notNull(),
    accountId: uuid('account_id').references(() => investmentAccounts.id, { onDelete: 'set null' }),
    assetId: uuid('asset_id').references(() => assets.id, { onDelete: 'restrict' }),
    txType: text('tx_type').notNull(), // BUY | SELL | DEPOSIT | WITHDRAWAL | DIVIDEND | INTEREST | FEE | TAX | STOCK_SPLIT | RIGHTS_ISSUE | TRANSFER_IN | TRANSFER_OUT
    txDate: timestamp('tx_date', { withTimezone: true }).notNull(),
    units: numeric('units', { precision: 20, scale: 4 }).notNull().default('0'), // shares (1 lot = 100)
    price: numeric('price', { precision: 20, scale: 4 }).notNull().default('0'),
    grossAmount: numeric('gross_amount', { precision: 22, scale: 4 }).notNull().default('0'),
    feeAmount: numeric('fee_amount', { precision: 20, scale: 4 }).notNull().default('0'),
    taxAmount: numeric('tax_amount', { precision: 20, scale: 4 }).notNull().default('0'),
    netAmount: numeric('net_amount', { precision: 22, scale: 4 }).notNull().default('0'),
    currency: text('currency').notNull().default('IDR'),
    splitRatio: numeric('split_ratio', { precision: 12, scale: 6 }),
    referenceCode: text('reference_code'),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('transactions_portfolio_date_idx').on(t.portfolioId, t.txDate),
    index('transactions_user_idx').on(t.userId),
  ]
);

export const transactionFees = pgTable('transaction_fees', {
  id: uuid('id').defaultRandom().primaryKey(),
  transactionId: uuid('transaction_id')
    .references(() => transactions.id, { onDelete: 'cascade' })
    .notNull(),
  feeType: text('fee_type').notNull(), // BROKER | LEVY | VAT | PPH_FINAL | DIVIDEND_TAX
  amount: numeric('amount', { precision: 20, scale: 4 }).notNull(),
});

export const cashMovements = pgTable(
  'cash_movements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    portfolioId: uuid('portfolio_id')
      .references(() => portfolios.id, { onDelete: 'cascade' })
      .notNull(),
    accountId: uuid('account_id').references(() => investmentAccounts.id, { onDelete: 'set null' }),
    transactionId: uuid('transaction_id').references(() => transactions.id, { onDelete: 'cascade' }),
    movementType: text('movement_type').notNull(), // CREDIT | DEBIT
    amount: numeric('amount', { precision: 22, scale: 4 }).notNull(),
    currency: text('currency').notNull().default('IDR'),
    movementDate: timestamp('movement_date', { withTimezone: true }).notNull(),
    description: text('description'),
  },
  (t) => [index('cash_movements_portfolio_idx').on(t.portfolioId, t.movementDate)]
);

export const holdingsSnapshots = pgTable(
  'holdings_snapshots',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    portfolioId: uuid('portfolio_id')
      .references(() => portfolios.id, { onDelete: 'cascade' })
      .notNull(),
    assetId: uuid('asset_id')
      .references(() => assets.id, { onDelete: 'cascade' })
      .notNull(),
    snapshotDate: date('snapshot_date').notNull(),
    units: numeric('units', { precision: 20, scale: 4 }).notNull(),
    avgCost: numeric('avg_cost', { precision: 20, scale: 4 }).notNull(),
    marketPrice: numeric('market_price', { precision: 20, scale: 4 }).notNull(),
    marketValue: numeric('market_value', { precision: 22, scale: 4 }).notNull(),
    unrealizedPnl: numeric('unrealized_pnl', { precision: 22, scale: 4 }).notNull(),
  },
  (t) => [uniqueIndex('holdings_snap_port_asset_date_idx').on(t.portfolioId, t.assetId, t.snapshotDate)]
);

export const portfolioSnapshots = pgTable(
  'portfolio_snapshots',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    portfolioId: uuid('portfolio_id')
      .references(() => portfolios.id, { onDelete: 'cascade' })
      .notNull(),
    snapshotDate: date('snapshot_date').notNull(),
    equityValue: numeric('equity_value', { precision: 22, scale: 4 }).notNull(),
    cashBalance: numeric('cash_balance', { precision: 22, scale: 4 }).notNull(),
    totalValue: numeric('total_value', { precision: 22, scale: 4 }).notNull(),
    investedCapital: numeric('invested_capital', { precision: 22, scale: 4 }).notNull(),
    dailyReturnPct: numeric('daily_return_pct', { precision: 14, scale: 6 }),
    cumulativeReturnPct: numeric('cumulative_return_pct', { precision: 14, scale: 6 }),
  },
  (t) => [uniqueIndex('portfolio_snap_port_date_idx').on(t.portfolioId, t.snapshotDate)]
);

// ============================================================================
// 4. MARKET DATA
// ============================================================================

export const marketPrices = pgTable(
  'market_prices',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    assetId: uuid('asset_id')
      .references(() => assets.id, { onDelete: 'cascade' })
      .notNull(),
    priceDate: date('price_date').notNull(),
    open: numeric('open', { precision: 20, scale: 4 }).notNull(),
    high: numeric('high', { precision: 20, scale: 4 }).notNull(),
    low: numeric('low', { precision: 20, scale: 4 }).notNull(),
    close: numeric('close', { precision: 20, scale: 4 }).notNull(),
    adjClose: numeric('adj_close', { precision: 20, scale: 4 }).notNull(),
    volume: numeric('volume', { precision: 22, scale: 0 }).notNull().default('0'),
    tradingValue: numeric('trading_value', { precision: 24, scale: 2 }).notNull().default('0'),
    sourceProvider: text('source_provider').notNull(),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('market_prices_asset_date_idx').on(t.assetId, t.priceDate),
    index('market_prices_date_idx').on(t.priceDate),
  ]
);

export const intradayPrices = pgTable(
  'intraday_prices',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    assetId: uuid('asset_id')
      .references(() => assets.id, { onDelete: 'cascade' })
      .notNull(),
    timestampUtc: timestamp('timestamp_utc', { withTimezone: true }).notNull(),
    interval: text('interval').notNull().default('15m'),
    open: numeric('open', { precision: 20, scale: 4 }).notNull(),
    high: numeric('high', { precision: 20, scale: 4 }).notNull(),
    low: numeric('low', { precision: 20, scale: 4 }).notNull(),
    close: numeric('close', { precision: 20, scale: 4 }).notNull(),
    volume: numeric('volume', { precision: 22, scale: 0 }).notNull().default('0'),
    sourceProvider: text('source_provider').notNull(),
  },
  (t) => [uniqueIndex('intraday_asset_ts_interval_idx').on(t.assetId, t.timestampUtc, t.interval)]
);

export const marketIndices = pgTable('market_indices', {
  id: uuid('id').defaultRandom().primaryKey(),
  symbol: text('symbol').notNull().unique(), // ^JKSE, ^JKLQ45, IDX30, IDX80
  name: text('name').notNull(),
  description: text('description'),
  currency: text('currency').notNull().default('IDR'),
});

export const indexPrices = pgTable(
  'index_prices',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    indexId: uuid('index_id')
      .references(() => marketIndices.id, { onDelete: 'cascade' })
      .notNull(),
    priceDate: date('price_date').notNull(),
    open: numeric('open', { precision: 20, scale: 4 }).notNull(),
    high: numeric('high', { precision: 20, scale: 4 }).notNull(),
    low: numeric('low', { precision: 20, scale: 4 }).notNull(),
    close: numeric('close', { precision: 20, scale: 4 }).notNull(),
    volume: numeric('volume', { precision: 22, scale: 0 }).notNull().default('0'),
    sourceProvider: text('source_provider').notNull(),
    fetchedAt: timestamp('fetched_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('index_prices_idx_date').on(t.indexId, t.priceDate)]
);

export const fxRates = pgTable(
  'fx_rates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    baseCurrency: text('base_currency').notNull(),
    quoteCurrency: text('quote_currency').notNull(),
    rateDate: date('rate_date').notNull(),
    rate: numeric('rate', { precision: 20, scale: 6 }).notNull(),
    sourceProvider: text('source_provider').notNull(),
  },
  (t) => [uniqueIndex('fx_rates_pair_date_idx').on(t.baseCurrency, t.quoteCurrency, t.rateDate)]
);

export const marketStatistics = pgTable(
  'market_statistics',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    assetId: uuid('asset_id')
      .references(() => assets.id, { onDelete: 'cascade' })
      .notNull(),
    statDate: date('stat_date').notNull(),
    marketCap: numeric('market_cap', { precision: 24, scale: 2 }),
    avgVolume30d: numeric('avg_volume_30d', { precision: 22, scale: 0 }),
    high52w: numeric('high_52w', { precision: 20, scale: 4 }),
    low52w: numeric('low_52w', { precision: 20, scale: 4 }),
    beta1y: numeric('beta_1y', { precision: 10, scale: 4 }),
    sourceProvider: text('source_provider').notNull(),
  },
  (t) => [uniqueIndex('market_stats_asset_date_idx').on(t.assetId, t.statDate)]
);

export const priceAdjustments = pgTable('price_adjustments', {
  id: uuid('id').defaultRandom().primaryKey(),
  assetId: uuid('asset_id')
    .references(() => assets.id, { onDelete: 'cascade' })
    .notNull(),
  effectiveDate: date('effective_date').notNull(),
  adjustmentFactor: numeric('adjustment_factor', { precision: 16, scale: 8 }).notNull(),
  reason: text('reason').notNull(),
});

// ============================================================================
// 5. FUNDAMENTAL DATA
// ============================================================================

export const companyProfiles = pgTable('company_profiles', {
  id: uuid('id').defaultRandom().primaryKey(),
  assetId: uuid('asset_id')
    .references(() => assets.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  overview: text('overview').notNull(),
  businessSegments: jsonb('business_segments').$type<Array<{ name: string; revenueSharePct: number }>>().default([]),
  management: jsonb('management').$type<Array<{ name: string; role: string }>>().default([]),
  competitiveLandscape: text('competitive_landscape'),
  auditor: text('auditor'),
  sourceProvider: text('source_provider').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const financialPeriods = pgTable(
  'financial_periods',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    fiscalYear: integer('fiscal_year').notNull(),
    fiscalQuarter: integer('fiscal_quarter').notNull(), // 0 = Annual, 1-4 = Quarterly
    periodType: text('period_type').notNull(), // ANNUAL | QUARTERLY | TTM
    periodEndDate: date('period_end_date').notNull(),
    label: text('label').notNull(),
  },
  (t) => [uniqueIndex('financial_periods_yr_q_type_idx').on(t.fiscalYear, t.fiscalQuarter, t.periodType)]
);

export const financialStatements = pgTable(
  'financial_statements',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    assetId: uuid('asset_id')
      .references(() => assets.id, { onDelete: 'cascade' })
      .notNull(),
    periodId: uuid('period_id')
      .references(() => financialPeriods.id, { onDelete: 'cascade' })
      .notNull(),
    statementType: text('statement_type').notNull(), // INCOME | BALANCE | CASHFLOW
    currency: text('currency').notNull().default('IDR'),
    publicationDate: date('publication_date').notNull(),
    sourceProvider: text('source_provider').notNull(),
    isAudited: boolean('is_audited').notNull().default(true),
  },
  (t) => [uniqueIndex('fin_stmt_asset_period_type_idx').on(t.assetId, t.periodId, t.statementType)]
);

export const financialStatementItems = pgTable(
  'financial_statement_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    statementId: uuid('statement_id')
      .references(() => financialStatements.id, { onDelete: 'cascade' })
      .notNull(),
    lineCode: text('line_code').notNull(),
    lineName: text('line_name').notNull(),
    amount: numeric('amount', { precision: 24, scale: 2 }).notNull(),
    displayOrder: integer('display_order').notNull().default(0),
  },
  (t) => [uniqueIndex('fin_stmt_items_stmt_code_idx').on(t.statementId, t.lineCode)]
);

export const financialRatios = pgTable(
  'financial_ratios',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    assetId: uuid('asset_id')
      .references(() => assets.id, { onDelete: 'cascade' })
      .notNull(),
    periodId: uuid('period_id')
      .references(() => financialPeriods.id, { onDelete: 'cascade' })
      .notNull(),
    asOfDate: date('as_of_date').notNull(),
    per: numeric('per', { precision: 14, scale: 4 }),
    pbv: numeric('pbv', { precision: 14, scale: 4 }),
    peg: numeric('peg', { precision: 14, scale: 4 }),
    evEbitda: numeric('ev_ebitda', { precision: 14, scale: 4 }),
    roePct: numeric('roe_pct', { precision: 12, scale: 4 }),
    roaPct: numeric('roa_pct', { precision: 12, scale: 4 }),
    roicPct: numeric('roic_pct', { precision: 12, scale: 4 }),
    der: numeric('der', { precision: 12, scale: 4 }),
    currentRatio: numeric('current_ratio', { precision: 12, scale: 4 }),
    grossMarginPct: numeric('gross_margin_pct', { precision: 12, scale: 4 }),
    operatingMarginPct: numeric('operating_margin_pct', { precision: 12, scale: 4 }),
    netMarginPct: numeric('net_margin_pct', { precision: 12, scale: 4 }),
    revenueGrowthPct: numeric('revenue_growth_pct', { precision: 12, scale: 4 }),
    epsGrowthPct: numeric('eps_growth_pct', { precision: 12, scale: 4 }),
    netIncomeGrowthPct: numeric('net_income_growth_pct', { precision: 12, scale: 4 }),
    dividendYieldPct: numeric('dividend_yield_pct', { precision: 12, scale: 4 }),
    payoutRatioPct: numeric('payout_ratio_pct', { precision: 12, scale: 4 }),
    eps: numeric('eps', { precision: 16, scale: 4 }),
    bvps: numeric('bvps', { precision: 16, scale: 4 }),
    freeCashFlow: numeric('free_cash_flow', { precision: 24, scale: 2 }),
    sourceProvider: text('source_provider').notNull(),
  },
  (t) => [uniqueIndex('fin_ratios_asset_period_idx').on(t.assetId, t.periodId)]
);

export const shareholders = pgTable('shareholders', {
  id: uuid('id').defaultRandom().primaryKey(),
  assetId: uuid('asset_id')
    .references(() => assets.id, { onDelete: 'cascade' })
    .notNull(),
  holderName: text('holder_name').notNull(),
  holderType: text('holder_type').notNull(), // CONTROLLING | INSTITUTIONAL | PUBLIC | TREASURY
  shares: numeric('shares', { precision: 22, scale: 0 }).notNull(),
  ownershipPct: numeric('ownership_pct', { precision: 8, scale: 4 }).notNull(),
  asOfDate: date('as_of_date').notNull(),
});

export const earningsEvents = pgTable('earnings_events', {
  id: uuid('id').defaultRandom().primaryKey(),
  assetId: uuid('asset_id')
    .references(() => assets.id, { onDelete: 'cascade' })
    .notNull(),
  eventDate: date('event_date').notNull(),
  fiscalPeriod: text('fiscal_period').notNull(),
  epsActual: numeric('eps_actual', { precision: 16, scale: 4 }),
  epsEstimate: numeric('eps_estimate', { precision: 16, scale: 4 }),
  revenueActual: numeric('revenue_actual', { precision: 24, scale: 2 }),
});

// ============================================================================
// 6. DIVIDEND & CORPORATE ACTIONS
// ============================================================================

export const dividends = pgTable(
  'dividends',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    assetId: uuid('asset_id')
      .references(() => assets.id, { onDelete: 'cascade' })
      .notNull(),
    fiscalYear: integer('fiscal_year').notNull(),
    dividendType: text('dividend_type').notNull().default('FINAL'), // INTERIM | FINAL | SPECIAL
    dps: numeric('dps', { precision: 16, scale: 4 }).notNull(),
    currency: text('currency').notNull().default('IDR'),
    cumDate: date('cum_date'),
    exDate: date('ex_date').notNull(),
    recordingDate: date('recording_date'),
    paymentDate: date('payment_date'),
    sourceProvider: text('source_provider').notNull(),
  },
  (t) => [uniqueIndex('dividends_asset_ex_type_idx').on(t.assetId, t.exDate, t.dividendType)]
);

export const dividendPayments = pgTable('dividend_payments', {
  id: uuid('id').defaultRandom().primaryKey(),
  portfolioId: uuid('portfolio_id')
    .references(() => portfolios.id, { onDelete: 'cascade' })
    .notNull(),
  dividendId: uuid('dividend_id')
    .references(() => dividends.id, { onDelete: 'cascade' })
    .notNull(),
  transactionId: uuid('transaction_id').references(() => transactions.id, { onDelete: 'set null' }),
  eligibleUnits: numeric('eligible_units', { precision: 20, scale: 4 }).notNull(),
  grossAmount: numeric('gross_amount', { precision: 22, scale: 4 }).notNull(),
  taxAmount: numeric('tax_amount', { precision: 22, scale: 4 }).notNull(),
  netAmount: numeric('net_amount', { precision: 22, scale: 4 }).notNull(),
  paidAt: date('paid_at').notNull(),
});

export const corporateActions = pgTable('corporate_actions', {
  id: uuid('id').defaultRandom().primaryKey(),
  assetId: uuid('asset_id')
    .references(() => assets.id, { onDelete: 'cascade' })
    .notNull(),
  actionType: text('action_type').notNull(), // STOCK_SPLIT | REVERSE_SPLIT | RIGHTS_ISSUE | BONUS_SHARES | CASH_DIVIDEND
  announcementDate: date('announcement_date'),
  effectiveDate: date('effective_date').notNull(),
  ratioNumerator: numeric('ratio_numerator', { precision: 14, scale: 4 }),
  ratioDenominator: numeric('ratio_denominator', { precision: 14, scale: 4 }),
  exercisePrice: numeric('exercise_price', { precision: 20, scale: 4 }),
  description: text('description').notNull(),
  sourceProvider: text('source_provider').notNull(),
});

export const stockSplits = pgTable('stock_splits', {
  id: uuid('id').defaultRandom().primaryKey(),
  assetId: uuid('asset_id')
    .references(() => assets.id, { onDelete: 'cascade' })
    .notNull(),
  effectiveDate: date('effective_date').notNull(),
  oldShares: numeric('old_shares', { precision: 12, scale: 4 }).notNull(),
  newShares: numeric('new_shares', { precision: 12, scale: 4 }).notNull(),
  isReverse: boolean('is_reverse').notNull().default(false),
});

export const rightsIssues = pgTable('rights_issues', {
  id: uuid('id').defaultRandom().primaryKey(),
  assetId: uuid('asset_id')
    .references(() => assets.id, { onDelete: 'cascade' })
    .notNull(),
  cumDate: date('cum_date'),
  exDate: date('ex_date').notNull(),
  oldShares: numeric('old_shares', { precision: 12, scale: 4 }).notNull(),
  newRights: numeric('new_rights', { precision: 12, scale: 4 }).notNull(),
  exercisePrice: numeric('exercise_price', { precision: 20, scale: 4 }).notNull(),
});

// ============================================================================
// 7. RESEARCH
// ============================================================================

export const watchlists = pgTable('watchlists', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  description: text('description'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const watchlistItems = pgTable(
  'watchlist_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    watchlistId: uuid('watchlist_id')
      .references(() => watchlists.id, { onDelete: 'cascade' })
      .notNull(),
    assetId: uuid('asset_id')
      .references(() => assets.id, { onDelete: 'cascade' })
      .notNull(),
    targetBuyPrice: numeric('target_buy_price', { precision: 20, scale: 4 }),
    targetSellPrice: numeric('target_sell_price', { precision: 20, scale: 4 }),
    note: text('note'),
    addedAt: timestamp('added_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('watchlist_items_wl_asset_idx').on(t.watchlistId, t.assetId)]
);

export const investmentTheses = pgTable('investment_theses', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  assetId: uuid('asset_id').references(() => assets.id, { onDelete: 'set null' }),
  portfolioId: uuid('portfolio_id').references(() => portfolios.id, { onDelete: 'set null' }),
  title: text('title').notNull(),
  conviction: text('conviction').notNull().default('MEDIUM'), // HIGH | MEDIUM | LOW
  horizon: text('horizon').notNull().default('1-3 Tahun'),
  targetPrice: numeric('target_price', { precision: 20, scale: 4 }),
  entryRationale: text('entry_rationale').notNull(),
  exitRationale: text('exit_rationale'),
  riskFactors: text('risk_factors').notNull(),
  catalysts: text('catalysts'),
  status: text('status').notNull().default('ACTIVE'), // ACTIVE | CLOSED | WATCHING
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const researchNotes = pgTable('research_notes', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  thesisId: uuid('thesis_id').references(() => investmentTheses.id, { onDelete: 'set null' }),
  assetId: uuid('asset_id').references(() => assets.id, { onDelete: 'set null' }),
  portfolioId: uuid('portfolio_id').references(() => portfolios.id, { onDelete: 'set null' }),
  transactionId: uuid('transaction_id').references(() => transactions.id, { onDelete: 'set null' }),
  backtestRunId: uuid('backtest_run_id'),
  title: text('title').notNull(),
  category: text('category').notNull().default('RESEARCH'), // RESEARCH | ENTRY | EXIT | POST_MORTEM | CATALYST
  content: text('content').notNull(),
  tags: jsonb('tags').$type<string[]>().default([]),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
});

export const customScreeners = pgTable('custom_screeners', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  description: text('description'),
  logicOperator: text('logic_operator').notNull().default('AND'), // AND | OR
  conditions: jsonb('conditions').$type<Array<Record<string, unknown>>>().notNull(),
  customFormula: text('custom_formula'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const alerts = pgTable('alerts', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  assetId: uuid('asset_id')
    .references(() => assets.id, { onDelete: 'cascade' })
    .notNull(),
  conditionType: text('condition_type').notNull(), // PRICE_ABOVE | PRICE_BELOW | RSI_BELOW | RSI_ABOVE
  thresholdValue: numeric('threshold_value', { precision: 20, scale: 4 }).notNull(),
  isTriggered: boolean('is_triggered').notNull().default(false),
  triggeredAt: timestamp('triggered_at', { withTimezone: true }),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const portfolioAlertRules = pgTable(
  'portfolio_alert_rules',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    portfolioId: uuid('portfolio_id')
      .references(() => portfolios.id, { onDelete: 'cascade' })
      .notNull(),
    assetId: uuid('asset_id')
      .references(() => assets.id, { onDelete: 'cascade' })
      .notNull(),
    direction: text('direction').notNull(), // DROP_BELOW | TARGET_PROFIT_ABOVE
    metric: text('metric').notNull(), // PRICE | PNL_PCT
    thresholdValue: numeric('threshold_value', { precision: 20, scale: 4 }).notNull(),
    cooldownMinutes: integer('cooldown_minutes').notNull().default(60),
    isActive: boolean('is_active').notNull().default(true),
    lastTriggeredAt: timestamp('last_triggered_at', { withTimezone: true }),
    lastEvaluatedAt: timestamp('last_evaluated_at', { withTimezone: true }),
    note: text('note'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('portfolio_alert_rules_user_port_idx').on(t.userId, t.portfolioId)]
);

export const portfolioNotifications = pgTable(
  'portfolio_notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    portfolioId: uuid('portfolio_id')
      .references(() => portfolios.id, { onDelete: 'cascade' })
      .notNull(),
    ruleId: uuid('rule_id')
      .references(() => portfolioAlertRules.id, { onDelete: 'cascade' })
      .notNull(),
    assetId: uuid('asset_id')
      .references(() => assets.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    direction: text('direction').notNull(), // DROP_BELOW | TARGET_PROFIT_ABOVE
    metric: text('metric').notNull(), // PRICE | PNL_PCT
    thresholdValue: numeric('threshold_value', { precision: 20, scale: 4 }).notNull(),
    observedPrice: numeric('observed_price', { precision: 20, scale: 4 }).notNull(),
    observedPnlPct: numeric('observed_pnl_pct', { precision: 12, scale: 4 }),
    severity: text('severity').notNull(), // warning | positive
    title: text('title').notNull(),
    message: text('message').notNull(),
    isRead: boolean('is_read').notNull().default(false),
    readAt: timestamp('read_at', { withTimezone: true }),
    triggeredAt: timestamp('triggered_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('portfolio_notifications_user_triggered_idx').on(t.userId, t.triggeredAt)]
);

export const portfolioTargets = pgTable(
  'portfolio_targets',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    portfolioId: uuid('portfolio_id')
      .references(() => portfolios.id, { onDelete: 'cascade' })
      .notNull(),
    assetId: uuid('asset_id')
      .references(() => assets.id, { onDelete: 'cascade' })
      .notNull(),
    targetWeightPct: numeric('target_weight_pct', { precision: 8, scale: 4 }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('portfolio_targets_port_asset_idx').on(t.portfolioId, t.assetId)]
);

export const benchmarkDefinitions = pgTable('benchmark_definitions', {
  id: uuid('id').defaultRandom().primaryKey(),
  symbol: text('symbol').notNull().unique(),
  name: text('name').notNull(),
  description: text('description'),
  indexId: uuid('index_id').references(() => marketIndices.id, { onDelete: 'set null' }),
});

// ============================================================================
// 8. BACKTESTING
// ============================================================================

export const strategies = pgTable('strategies', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  name: text('name').notNull(),
  strategyType: text('strategy_type').notNull(),
  description: text('description'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const strategyVersions = pgTable('strategy_versions', {
  id: uuid('id').defaultRandom().primaryKey(),
  strategyId: uuid('strategy_id')
    .references(() => strategies.id, { onDelete: 'cascade' })
    .notNull(),
  versionNumber: integer('version_number').notNull().default(1),
  parameters: jsonb('parameters').$type<Record<string, unknown>>().notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const backtestRuns = pgTable('backtest_runs', {
  id: uuid('id').defaultRandom().primaryKey(),
  userId: uuid('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  strategyId: uuid('strategy_id').references(() => strategies.id, { onDelete: 'set null' }),
  strategyVersionId: uuid('strategy_version_id').references(() => strategyVersions.id, { onDelete: 'set null' }),
  quantStrategyId: uuid('quant_strategy_id'),
  name: text('name').notNull(),
  mode: text('mode').notNull().default('SINGLE_ASSET'), // SINGLE_ASSET | MULTI_ASSET | PORTFOLIO | BENCHMARK_COMPARE
  strategyType: text('strategy_type').notNull(),
  universe: text('universe').notNull(),
  timeframe: text('timeframe').notNull().default('1D'),
  startDate: date('start_date').notNull(),
  endDate: date('end_date').notNull(),
  initialCapital: numeric('initial_capital', { precision: 22, scale: 2 }).notNull(),
  engineVersion: text('engine_version').notNull().default('py-quant-2.0.0'),
  dataSnapshotId: text('data_snapshot_id'),
  parameters: jsonb('parameters').$type<Record<string, unknown>>().notNull(),
  dataReferences: jsonb('data_references').$type<Record<string, unknown>>().notNull().default({}),
  status: text('status').notNull().default('COMPLETED'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const backtestMetrics = pgTable('backtest_metrics', {
  id: uuid('id').defaultRandom().primaryKey(),
  runId: uuid('run_id')
    .references(() => backtestRuns.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  totalReturnPct: numeric('total_return_pct', { precision: 14, scale: 4 }).notNull(),
  cagrPct: numeric('cagr_pct', { precision: 14, scale: 4 }).notNull(),
  annualReturnPct: numeric('annual_return_pct', { precision: 14, scale: 4 }).notNull(),
  benchmarkReturnPct: numeric('benchmark_return_pct', { precision: 14, scale: 4 }).notNull(),
  excessReturnPct: numeric('excess_return_pct', { precision: 14, scale: 4 }).notNull(),
  volatilityPct: numeric('volatility_pct', { precision: 14, scale: 4 }).notNull(),
  sharpeRatio: numeric('sharpe_ratio', { precision: 12, scale: 4 }).notNull(),
  sortinoRatio: numeric('sortino_ratio', { precision: 12, scale: 4 }).notNull(),
  maxDrawdownPct: numeric('max_drawdown_pct', { precision: 14, scale: 4 }).notNull(),
  calmarRatio: numeric('calmar_ratio', { precision: 12, scale: 4 }).notNull(),
  winRatePct: numeric('win_rate_pct', { precision: 12, scale: 4 }).notNull(),
  profitFactor: numeric('profit_factor', { precision: 12, scale: 4 }).notNull(),
  numTrades: integer('num_trades').notNull(),
  turnoverPct: numeric('turnover_pct', { precision: 14, scale: 4 }).notNull(),
  extendedAnalytics: jsonb('extended_analytics').$type<Record<string, unknown>>().default({}),
});

export const backtestEquityCurves = pgTable(
  'backtest_equity_curves',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    runId: uuid('run_id')
      .references(() => backtestRuns.id, { onDelete: 'cascade' })
      .notNull(),
    curveDate: date('curve_date').notNull(),
    portfolioValue: numeric('portfolio_value', { precision: 22, scale: 2 }).notNull(),
    benchmarkValue: numeric('benchmark_value', { precision: 22, scale: 2 }).notNull(),
    drawdownPct: numeric('drawdown_pct', { precision: 12, scale: 4 }).notNull(),
  },
  (t) => [uniqueIndex('bt_equity_run_date_idx').on(t.runId, t.curveDate)]
);

export const backtestTrades = pgTable('backtest_trades', {
  id: uuid('id').defaultRandom().primaryKey(),
  runId: uuid('run_id')
    .references(() => backtestRuns.id, { onDelete: 'cascade' })
    .notNull(),
  tradeCode: text('trade_code'),
  strategyName: text('strategy_name'),
  tradeDate: date('trade_date').notNull(),
  entryDate: date('entry_date'),
  exitDate: date('exit_date'),
  symbol: text('symbol').notNull(),
  side: text('side').notNull(),
  units: numeric('units', { precision: 20, scale: 4 }).notNull(),
  price: numeric('price', { precision: 20, scale: 4 }).notNull(),
  entryPrice: numeric('entry_price', { precision: 20, scale: 4 }),
  exitPrice: numeric('exit_price', { precision: 20, scale: 4 }),
  fee: numeric('fee', { precision: 20, scale: 4 }).notNull(),
  pnl: numeric('pnl', { precision: 22, scale: 4 }),
  grossPnl: numeric('gross_pnl', { precision: 22, scale: 4 }),
  netPnl: numeric('net_pnl', { precision: 22, scale: 4 }),
  returnPct: numeric('return_pct', { precision: 12, scale: 4 }),
  holdingDays: integer('holding_days'),
  exitReason: text('exit_reason'),
  rMultiple: numeric('r_multiple', { precision: 12, scale: 4 }),
});

export const backtestPositions = pgTable('backtest_positions', {
  id: uuid('id').defaultRandom().primaryKey(),
  runId: uuid('run_id')
    .references(() => backtestRuns.id, { onDelete: 'cascade' })
    .notNull(),
  symbol: text('symbol').notNull(),
  units: numeric('units', { precision: 20, scale: 4 }).notNull(),
  marketValue: numeric('market_value', { precision: 22, scale: 2 }).notNull(),
  weightPct: numeric('weight_pct', { precision: 10, scale: 4 }).notNull(),
});

export const backtestLogs = pgTable('backtest_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  runId: uuid('run_id')
    .references(() => backtestRuns.id, { onDelete: 'cascade' })
    .notNull(),
  logLevel: text('log_level').notNull().default('INFO'),
  message: text('message').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

// ============================================================================
// 9. DATA OPERATIONS
// ============================================================================

export const dataProviders = pgTable('data_providers', {
  id: uuid('id').defaultRandom().primaryKey(),
  code: text('code').notNull().unique(), // YAHOO_IDX | IDX_OFFICIAL | FUNDAMENTAL_FEED | BI_MACRO
  name: text('name').notNull(),
  providerType: text('provider_type').notNull(),
  priority: integer('priority').notNull().default(1),
  capabilities: jsonb('capabilities').$type<string[]>().notNull(),
  isEnabled: boolean('is_enabled').notNull().default(true),
  healthStatus: text('health_status').notNull().default('HEALTHY'), // HEALTHY | DEGRADED | DOWN
  lastCheckedAt: timestamp('last_checked_at', { withTimezone: true }),
  lastSuccessAt: timestamp('last_success_at', { withTimezone: true }),
  lastError: text('last_error'),
});

export const providerMappings = pgTable(
  'provider_mappings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    providerId: uuid('provider_id')
      .references(() => dataProviders.id, { onDelete: 'cascade' })
      .notNull(),
    assetId: uuid('asset_id')
      .references(() => assets.id, { onDelete: 'cascade' })
      .notNull(),
    externalSymbol: text('external_symbol').notNull(),
  },
  (t) => [uniqueIndex('provider_mappings_prov_asset_idx').on(t.providerId, t.assetId)]
);

export const dataSyncJobs = pgTable('data_sync_jobs', {
  id: uuid('id').defaultRandom().primaryKey(),
  providerCode: text('provider_code').notNull(),
  jobType: text('job_type').notNull(), // DAILY_PRICES | UNIVERSE | INDICES | DIVIDENDS | FUNDAMENTALS
  status: text('status').notNull(), // RUNNING | SUCCESS | PARTIAL | FAILED
  recordsProcessed: integer('records_processed').notNull().default(0),
  recordsRejected: integer('records_rejected').notNull().default(0),
  startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
  finishedAt: timestamp('finished_at', { withTimezone: true }),
  errorSummary: text('error_summary'),
});

export const dataSyncLogs = pgTable('data_sync_logs', {
  id: uuid('id').defaultRandom().primaryKey(),
  jobId: uuid('job_id')
    .references(() => dataSyncJobs.id, { onDelete: 'cascade' })
    .notNull(),
  level: text('level').notNull(),
  symbol: text('symbol'),
  message: text('message').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const dataQualityIssues = pgTable('data_quality_issues', {
  id: uuid('id').defaultRandom().primaryKey(),
  assetId: uuid('asset_id').references(() => assets.id, { onDelete: 'set null' }),
  providerCode: text('provider_code').notNull(),
  issueType: text('issue_type').notNull(), // STALE_DATA | MISSING_VALUE | OUTLIER | INVALID_PRICE | DUPLICATE | SYMBOL_ERROR
  severity: text('severity').notNull().default('WARNING'),
  description: text('description').notNull(),
  detectedAt: timestamp('detected_at', { withTimezone: true }).defaultNow().notNull(),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
});

export const dataSourceObservations = pgTable('data_source_observations', {
  id: uuid('id').defaultRandom().primaryKey(),
  providerCode: text('provider_code').notNull(),
  entityType: text('entity_type').notNull(),
  entityKey: text('entity_key').notNull(),
  observedAt: timestamp('observed_at', { withTimezone: true }).defaultNow().notNull(),
  payloadHash: text('payload_hash').notNull(),
  isValid: boolean('is_valid').notNull().default(true),
});

export const auditLogs = pgTable(
  'audit_logs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    action: text('action').notNull(),
    entityType: text('entity_type').notNull(),
    entityId: text('entity_id'),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().default({}),
    ipAddress: text('ip_address'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('audit_logs_user_created_idx').on(t.userId, t.createdAt)]
);

// ============================================================================
// 10. QUANTITATIVE RESEARCH INFRASTRUCTURE
// ============================================================================

export const marketDataSources = pgTable('market_data_sources', {
  id: uuid('id').defaultRandom().primaryKey(),
  providerId: uuid('provider_id').references(() => dataProviders.id, { onDelete: 'set null' }),
  code: text('code').notNull().unique(), // YAHOO_FINANCE | IDX_OFFICIAL | CSV_IMPORT | HISTORICAL_DB
  name: text('name').notNull(),
  adapterType: text('adapter_type').notNull(), // API | VENDOR_FEED | CSV | DATABASE
  isActive: boolean('is_active').notNull().default(true),
  requiresCredentials: boolean('requires_credentials').notNull().default(false),
  rateLimitRpm: integer('rate_limit_rpm').notNull().default(60),
  healthStatus: text('health_status').notNull().default('HEALTHY'), // HEALTHY | DEGRADED | STANDBY | DOWN
  lastCheckedAt: timestamp('last_checked_at', { withTimezone: true }),
  config: jsonb('config').$type<Record<string, unknown>>().default({}),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
});

export const marketInstruments = pgTable(
  'market_instruments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    assetId: uuid('asset_id').references(() => assets.id, { onDelete: 'cascade' }).unique(),
    exchangeId: uuid('exchange_id').references(() => exchanges.id, { onDelete: 'set null' }),
    symbol: text('symbol').notNull().unique(), // e.g., BBCA.JK or ^JKSE
    baseTicker: text('base_ticker').notNull(), // e.g., BBCA
    name: text('name').notNull(),
    instrumentType: text('instrument_type').notNull().default('EQUITY'), // EQUITY | INDEX | ETF | FX
    currency: text('currency').notNull().default('IDR'),
    lotSize: integer('lot_size').notNull().default(100),
    sectorName: text('sector_name'),
    isBenchmark: boolean('is_benchmark').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('market_instruments_base_ticker_idx').on(t.baseTicker),
    index('market_instruments_type_idx').on(t.instrumentType),
  ]
);

export const marketDataImports = pgTable(
  'market_data_imports',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    sourceId: uuid('source_id').references(() => marketDataSources.id, { onDelete: 'set null' }),
    instrumentId: uuid('instrument_id').references(() => marketInstruments.id, { onDelete: 'set null' }),
    symbol: text('symbol').notNull(),
    timeframe: text('timeframe').notNull().default('1d'),
    fileName: text('file_name'),
    rowsTotal: integer('rows_total').notNull().default(0),
    rowsAccepted: integer('rows_accepted').notNull().default(0),
    rowsRejected: integer('rows_rejected').notNull().default(0),
    status: text('status').notNull().default('COMPLETED'), // COMPLETED | PARTIAL | FAILED
    validationSummary: jsonb('validation_summary').$type<Record<string, unknown>>().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('market_data_imports_user_created_idx').on(t.userId, t.createdAt)]
);

export const marketBars = pgTable(
  'market_bars',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    instrumentId: uuid('instrument_id')
      .references(() => marketInstruments.id, { onDelete: 'cascade' })
      .notNull(),
    sourceId: uuid('source_id').references(() => marketDataSources.id, { onDelete: 'set null' }),
    importId: uuid('import_id').references(() => marketDataImports.id, { onDelete: 'set null' }),
    timeframe: text('timeframe').notNull().default('1d'), // 1d | 1w | 15m
    barTimestamp: timestamp('bar_timestamp', { withTimezone: true }).notNull(),
    barDate: date('bar_date').notNull(),
    open: numeric('open', { precision: 20, scale: 4 }).notNull(),
    high: numeric('high', { precision: 20, scale: 4 }).notNull(),
    low: numeric('low', { precision: 20, scale: 4 }).notNull(),
    close: numeric('close', { precision: 20, scale: 4 }).notNull(),
    adjClose: numeric('adj_close', { precision: 20, scale: 4 }).notNull(),
    volume: numeric('volume', { precision: 22, scale: 0 }).notNull().default('0'),
    tradingSession: text('trading_session').notNull().default('IDX_REGULAR'), // IDX_REGULAR | IDX_SESSION_1 | IDX_SESSION_2 | INDEX_CLOSE
    dataSource: text('data_source').notNull(),
    dataQualityStatus: text('data_quality_status').notNull().default('VERIFIED'), // VERIFIED | ADJUSTED | OUTLIER_FLAGGED | IMPORTED
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('market_bars_inst_tf_ts_idx').on(t.instrumentId, t.timeframe, t.barTimestamp),
    index('market_bars_inst_date_idx').on(t.instrumentId, t.barDate),
  ]
);

export const quantStrategies = pgTable(
  'quant_strategies',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    legacyStrategyId: uuid('legacy_strategy_id').references(() => strategies.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    slug: text('slug').notNull(),
    category: text('category').notNull().default('MOMENTUM'), // TREND | MOMENTUM | MEAN_REVERSION | VALUE | QUALITY | MULTI_FACTOR
    universeDefault: text('universe_default').notNull().default('LQ45'),
    description: text('description'),
    entryRules: jsonb('entry_rules').$type<Array<Record<string, unknown>>>().notNull().default([]),
    exitRules: jsonb('exit_rules').$type<Array<Record<string, unknown>>>().notNull().default([]),
    riskRules: jsonb('risk_rules').$type<Record<string, unknown>>().notNull().default({}),
    activeVersion: integer('active_version').notNull().default(1),
    isTemplate: boolean('is_template').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('quant_strategies_user_idx').on(t.userId),
    uniqueIndex('quant_strategies_user_slug_idx').on(t.userId, t.slug),
  ]
);

export const strategyParameters = pgTable(
  'strategy_parameters',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    quantStrategyId: uuid('quant_strategy_id')
      .references(() => quantStrategies.id, { onDelete: 'cascade' })
      .notNull(),
    strategyVersionId: uuid('strategy_version_id').references(() => strategyVersions.id, { onDelete: 'set null' }),
    paramKey: text('param_key').notNull(),
    paramLabel: text('param_label').notNull(),
    paramType: text('param_type').notNull().default('NUMBER'), // NUMBER | INTEGER | BOOLEAN | ENUM
    defaultValue: text('default_value').notNull(),
    minValue: numeric('min_value', { precision: 18, scale: 6 }),
    maxValue: numeric('max_value', { precision: 18, scale: 6 }),
    stepValue: numeric('step_value', { precision: 18, scale: 6 }),
    enumValues: jsonb('enum_values').$type<string[]>().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('strategy_params_strat_key_idx').on(t.quantStrategyId, t.paramKey)]
);

export const researchExperiments = pgTable(
  'research_experiments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    quantStrategyId: uuid('quant_strategy_id').references(() => quantStrategies.id, { onDelete: 'set null' }),
    strategyVersionId: uuid('strategy_version_id').references(() => strategyVersions.id, { onDelete: 'set null' }),
    backtestRunId: uuid('backtest_run_id').references(() => backtestRuns.id, { onDelete: 'set null' }),
    title: text('title').notNull(),
    hypothesis: text('hypothesis').notNull(),
    universe: text('universe').notNull().default('LQ45'),
    startDate: date('start_date').notNull(),
    endDate: date('end_date').notNull(),
    seed: integer('seed').notNull().default(42),
    dataHash: text('data_hash').notNull(),
    configSnapshot: jsonb('config_snapshot').$type<Record<string, unknown>>().notNull().default({}),
    metricsSnapshot: jsonb('metrics_snapshot').$type<Record<string, unknown>>().notNull().default({}),
    conclusion: text('conclusion'),
    status: text('status').notNull().default('REGISTERED'), // REGISTERED | RUNNING | COMPLETED | ARCHIVED
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('research_experiments_user_created_idx').on(t.userId, t.createdAt)]
);

export const riskSnapshots = pgTable(
  'risk_snapshots',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    portfolioId: uuid('portfolio_id').references(() => portfolios.id, { onDelete: 'cascade' }),
    backtestRunId: uuid('backtest_run_id').references(() => backtestRuns.id, { onDelete: 'cascade' }),
    scope: text('scope').notNull().default('PORTFOLIO'), // PORTFOLIO | BACKTEST | STRATEGY
    snapshotAt: timestamp('snapshot_at', { withTimezone: true }).defaultNow().notNull(),
    var95Pct: numeric('var_95_pct', { precision: 14, scale: 4 }),
    var99Pct: numeric('var_99_pct', { precision: 14, scale: 4 }),
    cvar95Pct: numeric('cvar_95_pct', { precision: 14, scale: 4 }),
    maxDrawdownPct: numeric('max_drawdown_pct', { precision: 14, scale: 4 }),
    annualizedVolPct: numeric('annualized_vol_pct', { precision: 14, scale: 4 }),
    sharpeRatio: numeric('sharpe_ratio', { precision: 12, scale: 4 }),
    beta: numeric('beta', { precision: 12, scale: 4 }),
    hhiConcentration: numeric('hhi_concentration', { precision: 12, scale: 4 }),
    stressSummary: jsonb('stress_summary').$type<Record<string, unknown>>().default({}),
  },
  (t) => [index('risk_snapshots_user_at_idx').on(t.userId, t.snapshotAt)]
);

export const optimizationRuns = pgTable(
  'optimization_runs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    quantStrategyId: uuid('quant_strategy_id').references(() => quantStrategies.id, { onDelete: 'set null' }),
    strategyVersionId: uuid('strategy_version_id').references(() => strategyVersions.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    method: text('method').notNull().default('GRID'), // GRID | RANDOM | BAYESIAN
    universe: text('universe').notNull().default('LQ45'),
    startDate: date('start_date').notNull(),
    endDate: date('end_date').notNull(),
    objectiveMetric: text('objective_metric').notNull().default('SHARPE_RATIO'), // SHARPE_RATIO | CAGR | CALMAR_RATIO | SORTINO_RATIO | MULTI_OBJECTIVE
    paramGrid: jsonb('param_grid').$type<Record<string, unknown>>().notNull().default({}),
    bestParams: jsonb('best_params').$type<Record<string, unknown>>().default({}),
    bestScore: numeric('best_score', { precision: 14, scale: 6 }),
    candidatesEvaluated: integer('candidates_evaluated').notNull().default(0),
    resultsSummary: jsonb('results_summary').$type<Array<Record<string, unknown>>>().default([]),
    status: text('status').notNull().default('COMPLETED'), // QUEUED | RUNNING | COMPLETED | FAILED | CANCELLED
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (t) => [index('optimization_runs_user_created_idx').on(t.userId, t.createdAt)]
);

export const strategyRules = pgTable(
  'strategy_rules',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    quantStrategyId: uuid('quant_strategy_id')
      .references(() => quantStrategies.id, { onDelete: 'cascade' })
      .notNull(),
    strategyVersionId: uuid('strategy_version_id').references(() => strategyVersions.id, { onDelete: 'set null' }),
    ruleGroup: text('rule_group').notNull().default('ENTRY_LONG'), // ENTRY_LONG | EXIT_LONG | ENTRY_SHORT | EXIT_SHORT | POSITION_FILTER | RISK_CONTROL
    logicOperator: text('logic_operator').notNull().default('AND'), // AND | OR
    dslVersion: text('dsl_version').notNull().default('1.0'),
    ruleJson: jsonb('rule_json').$type<Record<string, unknown>>().notNull(),
    isActive: boolean('is_active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('strategy_rules_strat_idx').on(t.quantStrategyId, t.sortOrder)]
);

export const backtestConfigs = pgTable(
  'backtest_configs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    quantStrategyId: uuid('quant_strategy_id').references(() => quantStrategies.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    mode: text('mode').notNull().default('SINGLE_ASSET'),
    timeframe: text('timeframe').notNull().default('1D'),
    executionTiming: text('execution_timing').notNull().default('NEXT_BAR_OPEN'), // NEXT_BAR_OPEN | SAME_BAR_CLOSE
    positionSizingMode: text('position_sizing_mode').notNull().default('PERCENT_EQUITY'),
    costModel: jsonb('cost_model').$type<Record<string, unknown>>().notNull().default({}),
    riskModel: jsonb('risk_model').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('backtest_configs_user_idx').on(t.userId)]
);

export const walkForwardRuns = pgTable(
  'walk_forward_runs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    quantStrategyId: uuid('quant_strategy_id').references(() => quantStrategies.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    windowMode: text('window_mode').notNull().default('ROLLING'), // ROLLING | EXPANDING
    foldsCount: integer('folds_count').notNull().default(4),
    inSamplePct: numeric('in_sample_pct', { precision: 6, scale: 2 }).notNull().default('60'),
    validationPct: numeric('validation_pct', { precision: 6, scale: 2 }).notNull().default('20'),
    outOfSamplePct: numeric('out_of_sample_pct', { precision: 6, scale: 2 }).notNull().default('20'),
    objectiveMetric: text('objective_metric').notNull().default('SHARPE_RATIO'),
    overfittingRisk: text('overfitting_risk').notNull().default('LOW'), // LOW | MODERATE | HIGH
    summary: jsonb('summary').$type<Record<string, unknown>>().notNull().default({}),
    foldsResult: jsonb('folds_result').$type<Array<Record<string, unknown>>>().notNull().default([]),
    status: text('status').notNull().default('COMPLETED'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('walk_forward_runs_user_idx').on(t.userId, t.createdAt)]
);

export const monteCarloRuns = pgTable(
  'monte_carlo_runs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    backtestRunId: uuid('backtest_run_id').references(() => backtestRuns.id, { onDelete: 'set null' }),
    method: text('method').notNull().default('TRADE_BOOTSTRAP'), // TRADE_BOOTSTRAP | RETURN_BOOTSTRAP
    iterations: integer('iterations').notNull().default(1000),
    seed: integer('seed').notNull().default(42),
    ruinThresholdPct: numeric('ruin_threshold_pct', { precision: 8, scale: 2 }).notNull().default('30'),
    riskOfRuinPct: numeric('risk_of_ruin_pct', { precision: 8, scale: 4 }).notNull().default('0'),
    percentiles: jsonb('percentiles').$type<Record<string, unknown>>().notNull().default({}),
    distribution: jsonb('distribution').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('monte_carlo_runs_user_idx').on(t.userId, t.createdAt)]
);

export const portfolioAllocations = pgTable(
  'portfolio_allocations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    backtestRunId: uuid('backtest_run_id')
      .references(() => backtestRuns.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    sector: text('sector'),
    allocationMethod: text('allocation_method').notNull().default('EQUAL_WEIGHT'),
    targetWeightPct: numeric('target_weight_pct', { precision: 10, scale: 4 }).notNull(),
    actualWeightPct: numeric('actual_weight_pct', { precision: 10, scale: 4 }).notNull(),
    contributionReturnPct: numeric('contribution_return_pct', { precision: 12, scale: 4 }).notNull(),
    volatilityPct: numeric('volatility_pct', { precision: 12, scale: 4 }),
  },
  (t) => [index('portfolio_alloc_run_idx').on(t.backtestRunId)]
);

// ============================================================================
// 11. SMART MONEY & CATALYST INTELLIGENCE LAB
// ============================================================================

export const brokerFlowRecords = pgTable(
  'broker_flow_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    tradeDate: date('trade_date').notNull(),
    brokerCode: text('broker_code').notNull(),
    buyValue: numeric('buy_value', { precision: 22, scale: 2 }).notNull().default('0'),
    sellValue: numeric('sell_value', { precision: 22, scale: 2 }).notNull().default('0'),
    buyVolume: numeric('buy_volume', { precision: 20, scale: 2 }).notNull().default('0'),
    sellVolume: numeric('sell_volume', { precision: 20, scale: 2 }).notNull().default('0'),
    sourceName: text('source_name').notNull().default('CSV_USER_IMPORT'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('broker_flow_user_sym_dt_code_idx').on(t.userId, t.symbol, t.tradeDate, t.brokerCode),
    index('broker_flow_user_sym_idx').on(t.userId, t.symbol),
  ]
);

export const orderFlowSnapshots = pgTable(
  'order_flow_snapshots',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    snapshotAt: timestamp('snapshot_at', { withTimezone: true }).defaultNow().notNull(),
    bidVolume: numeric('bid_volume', { precision: 20, scale: 2 }).notNull().default('0'),
    askVolume: numeric('ask_volume', { precision: 20, scale: 2 }).notNull().default('0'),
    buyInitiatedVolume: numeric('buy_initiated_volume', { precision: 20, scale: 2 }).notNull().default('0'),
    sellInitiatedVolume: numeric('sell_initiated_volume', { precision: 20, scale: 2 }).notNull().default('0'),
    bidPrice: numeric('bid_price', { precision: 18, scale: 4 }).notNull().default('0'),
    askPrice: numeric('ask_price', { precision: 18, scale: 4 }).notNull().default('0'),
    sourceName: text('source_name').notNull().default('CSV_USER_IMPORT'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('order_flow_user_sym_idx').on(t.userId, t.symbol)]
);

export const catalystNewsEntries = pgTable(
  'catalyst_news_entries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    url: text('url'),
    sourceName: text('source_name').notNull().default('Manual Input'),
    publishedAt: text('published_at'),
    category: text('category').notNull().default('MARKET_SENTIMENT'),
    subCategory: text('sub_category').notNull().default('GENERAL_MARKET'),
    matchedSymbols: jsonb('matched_symbols').$type<string[]>().notNull().default([]),
    affectedSectors: jsonb('affected_sectors').$type<string[]>().notNull().default([]),
    impactScore: numeric('impact_score', { precision: 8, scale: 2 }).notNull().default('0'),
    polarity: text('polarity').notNull().default('NEUTRAL'),
    isRumor: boolean('is_rumor').notNull().default(false),
    analysisJson: jsonb('analysis_json').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('catalyst_news_user_created_idx').on(t.userId, t.createdAt)]
);

export const smartMoneyReports = pgTable(
  'smart_money_reports',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    reportMode: text('report_mode').notNull().default('FULL_5_LEVEL'),
    summaryHeadline: text('summary_headline').notNull(),
    reportJson: jsonb('report_json').$type<Record<string, unknown>>().notNull().default({}),
    markdownContent: text('markdown_content').notNull(),
    modelUsed: text('model_used').notNull().default('deterministic-fallback'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('smart_money_reports_user_sym_idx').on(t.userId, t.symbol, t.createdAt)]
);

// ============================================================================
// 12. PHYSICS-INSPIRED STOCK SURGE PREDICTION ENGINE
// ============================================================================

export const physicsSignalJournal = pgTable(
  'physics_signal_journal',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    horizonKey: text('horizon_key').notNull().default('120m'),
    targetPct: numeric('target_pct', { precision: 8, scale: 2 }).notNull().default('2.00'),
    signalState: text('signal_state').notNull(), // HIGH_CONVICTION | CONFIRMED | PRE_SURGE | WATCH | NO_SIGNAL | INVALIDATED | EXPIRED
    regime: text('regime').notNull(),
    mci: numeric('mci', { precision: 8, scale: 2 }).notNull(),
    mspi: numeric('mspi', { precision: 8, scale: 2 }).notNull(),
    calibratedProbPct: numeric('calibrated_prob_pct', { precision: 8, scale: 2 }).notNull(),
    expectedNetReturnPct: numeric('expected_net_return_pct', { precision: 8, scale: 3 }).notNull(),
    entryPrice: numeric('entry_price', { precision: 20, scale: 4 }).notNull(),
    stopLoss: numeric('stop_loss', { precision: 20, scale: 4 }).notNull(),
    takeProfit1: numeric('take_profit_1', { precision: 20, scale: 4 }).notNull(),
    takeProfit2: numeric('take_profit_2', { precision: 20, scale: 4 }).notNull(),
    recommendedStyle: text('recommended_style').notNull().default('BALANCED'),
    dataBasis: text('data_basis').notNull().default('HISTORICAL_DAILY_OHLCV'),
    researchOnly: boolean('research_only').notNull().default(true),
    outcomeStatus: text('outcome_status').notNull().default('OPEN'), // OPEN | HIT_TARGET | STOPPED_OUT | EXPIRED
    realizedReturnPct: numeric('realized_return_pct', { precision: 8, scale: 3 }),
    notes: text('notes'),
    snapshotJson: jsonb('snapshot_json').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    evaluatedAt: timestamp('evaluated_at', { withTimezone: true }),
  },
  (t) => [index('physics_signal_journal_user_sym_idx').on(t.userId, t.symbol, t.createdAt)]
);

export const physicsModelRuns = pgTable(
  'physics_model_runs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    modelVersionId: text('model_version_id').notNull(),
    engineVersion: text('engine_version').notNull(),
    horizonBars: integer('horizon_bars').notNull().default(3),
    targetPct: numeric('target_pct', { precision: 8, scale: 2 }).notNull().default('2.00'),
    totalSamples: integer('total_samples').notNull().default(0),
    validationGatePassed: boolean('validation_gate_passed').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    brierScore: numeric('brier_score', { precision: 8, scale: 4 }).notNull().default('0.2500'),
    precisionScore: numeric('precision_score', { precision: 8, scale: 4 }).notNull().default('0.0000'),
    diagnosticsJson: jsonb('diagnostics_json').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('physics_model_runs_user_created_idx').on(t.userId, t.createdAt)]
);

// ============================================================================
// 13. UNIVERSAL WEB SYSTEM AUDIT ENGINE (UWSAE)
// ============================================================================

export const auditRuns = pgTable(
  'audit_runs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    targetName: text('target_name').notNull().default('WealthTerminal / WealthRio'),
    targetRoot: text('target_root').notNull().default('.'),
    environment: text('environment').notNull().default('LOCAL_DEV'),
    status: text('status').notNull().default('RUNNING'), // RUNNING | PAUSED | COMPLETED | STOPPED | FAILED
    currentModule: text('current_module'),
    selectedModules: jsonb('selected_modules').$type<string[]>().notNull().default([]),
    overallScore: numeric('overall_score', { precision: 8, scale: 2 }),
    coveragePct: numeric('coverage_pct', { precision: 8, scale: 2 }).notNull().default('0'),
    confidencePct: numeric('confidence_pct', { precision: 8, scale: 2 }).notNull().default('0'),
    productionReady: boolean('production_ready').notNull().default(false),
    criticalGateTriggered: boolean('critical_gate_triggered').notNull().default(false),
    scoreBreakdownJson: jsonb('score_breakdown_json').$type<Record<string, unknown>>().notNull().default({}),
    stackJson: jsonb('stack_json').$type<Record<string, unknown>>().notNull().default({}),
    summaryJson: jsonb('summary_json').$type<Record<string, unknown>>().notNull().default({}),
    reportJson: jsonb('report_json').$type<Record<string, unknown>>().notNull().default({}),
    logsJson: jsonb('logs_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
    startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
  },
  (t) => [index('audit_runs_user_started_idx').on(t.userId, t.startedAt)]
);

export const auditModuleResults = pgTable(
  'audit_module_results',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    runId: uuid('run_id')
      .references(() => auditRuns.id, { onDelete: 'cascade' })
      .notNull(),
    moduleKey: text('module_key').notNull(),
    moduleName: text('module_name').notNull(),
    scoreDimension: text('score_dimension').notNull(),
    status: text('status').notNull().default('NOT_TESTED'), // PASS | FAIL | WARNING | NOT_TESTED | BLOCKED | NOT_APPLICABLE
    score: numeric('score', { precision: 8, scale: 2 }),
    weightPct: numeric('weight_pct', { precision: 6, scale: 2 }).notNull().default('0'),
    coveragePct: numeric('coverage_pct', { precision: 6, scale: 2 }).notNull().default('0'),
    findingsCount: integer('findings_count').notNull().default(0),
    passedCount: integer('passed_count').notNull().default(0),
    failedCount: integer('failed_count').notNull().default(0),
    warningCount: integer('warning_count').notNull().default(0),
    blockedCount: integer('blocked_count').notNull().default(0),
    notTestedCount: integer('not_tested_count').notNull().default(0),
    evidenceJson: jsonb('evidence_json').$type<Record<string, unknown>>().notNull().default({}),
    intelligenceJson: jsonb('intelligence_json').$type<Record<string, unknown>>().notNull().default({}),
    durationMs: integer('duration_ms').notNull().default(0),
    executedAt: timestamp('executed_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('audit_module_results_run_key_idx').on(t.runId, t.moduleKey),
    index('audit_module_results_run_idx').on(t.runId),
  ]
);

export const auditFindings = pgTable(
  'audit_findings',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    runId: uuid('run_id')
      .references(() => auditRuns.id, { onDelete: 'cascade' })
      .notNull(),
    moduleKey: text('module_key').notNull(),
    findingCode: text('finding_code').notNull(),
    severity: text('severity').notNull().default('MEDIUM'), // CRITICAL | HIGH | MEDIUM | LOW | INFO
    title: text('title').notNull(),
    description: text('description').notNull(),
    rootCause: text('root_cause').notNull(),
    affectedFile: text('affected_file'),
    lineNumber: integer('line_number'),
    cvssScore: numeric('cvss_score', { precision: 4, scale: 1 }),
    likelihood: integer('likelihood').notNull().default(3),
    impact: integer('impact').notNull().default(3),
    riskScore: integer('risk_score').notNull().default(9),
    remediationStatus: text('remediation_status').notNull().default('OPEN'), // OPEN | RESOLVED | ACCEPTED_RISK
    recommendationQuick: text('recommendation_quick').notNull(),
    recommendationStandard: text('recommendation_standard').notNull(),
    recommendationStructural: text('recommendation_structural').notNull(),
    evidenceText: text('evidence_text'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('audit_findings_run_sev_idx').on(t.runId, t.severity)]
);

export const auditTestCases = pgTable(
  'audit_test_cases',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    runId: uuid('run_id')
      .references(() => auditRuns.id, { onDelete: 'cascade' })
      .notNull(),
    moduleKey: text('module_key').notNull(),
    testCode: text('test_code').notNull(),
    scenario: text('scenario').notNull(),
    testInput: text('test_input').notNull(),
    expectedResult: text('expected_result').notNull(),
    actualResult: text('actual_result').notNull(),
    status: text('status').notNull().default('NOT_TESTED'), // PASS | FAIL | WARNING | BLOCKED | NOT_TESTED | NOT_APPLICABLE
    errorDetails: text('error_details'),
    evidenceText: text('evidence_text'),
    durationMs: integer('duration_ms').notNull().default(0),
    executedAt: timestamp('executed_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('audit_test_cases_run_mod_idx').on(t.runId, t.moduleKey)]
);

// ============================================================================
// 14. PHASE 3 — INSTITUTIONAL INVESTMENT DECISION INTELLIGENCE PLATFORM
// ============================================================================

export const digitalTwins = pgTable(
  'digital_twins',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    entityType: text('entity_type').notNull(), // COMPANY | EQUITY_INSTRUMENT | INDUSTRY | MARKET_REGIME | PORTFOLIO | STRATEGY | FINANCIAL_MODEL
    entityId: text('entity_id').notNull(), // e.g., BBCA, PORT:<id>, REGIME:IDX
    name: text('name').notNull(),
    currentVersion: integer('current_version').notNull().default(1),
    validationStatus: text('validation_status').notNull().default('VERIFIED'), // VERIFIED | PARTIAL | STALE
    sourceRefsJson: jsonb('source_refs_json').$type<string[]>().notNull().default([]),
    assumptionsJson: jsonb('assumptions_json').$type<Record<string, unknown>>().notNull().default({}),
    modelRefsJson: jsonb('model_refs_json').$type<string[]>().notNull().default([]),
    stateJson: jsonb('state_json').$type<Record<string, unknown>>().notNull().default({}),
    lastSyncedAt: timestamp('last_synced_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('digital_twins_user_type_entity_idx').on(t.userId, t.entityType, t.entityId),
    index('digital_twins_user_idx').on(t.userId),
  ]
);

export const digitalTwinSnapshots = pgTable(
  'digital_twin_snapshots',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    twinId: uuid('twin_id')
      .references(() => digitalTwins.id, { onDelete: 'cascade' })
      .notNull(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    version: integer('version').notNull(),
    dataHash: text('data_hash').notNull(),
    stateJson: jsonb('state_json').$type<Record<string, unknown>>().notNull(),
    assumptionsJson: jsonb('assumptions_json').$type<Record<string, unknown>>().notNull().default({}),
    sourceRefsJson: jsonb('source_refs_json').$type<string[]>().notNull().default([]),
    createdBy: text('created_by').notNull().default('system'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('digital_twin_snaps_twin_ver_idx').on(t.twinId, t.version),
    index('digital_twin_snaps_user_idx').on(t.userId),
  ]
);

export const digitalTwinScenarios = pgTable(
  'digital_twin_scenarios',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    twinId: uuid('twin_id')
      .references(() => digitalTwins.id, { onDelete: 'cascade' })
      .notNull(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    scenarioType: text('scenario_type').notNull(), // MACRO | COMPANY | MARKET | PORTFOLIO | COMBINED
    caseKind: text('case_kind').notNull().default('USER_DEFINED'), // BASE | BULL | BEAR | USER_DEFINED | HISTORICAL_ANALOGUE | SEVERE_STRESS
    name: text('name').notNull(),
    estimationMode: text('estimation_mode').notNull().default('DETERMINISTIC'), // DETERMINISTIC | STATISTICAL | AI_ASSISTED
    version: text('version').notNull().default('dt-sim-3.0.0'),
    shocksJson: jsonb('shocks_json').$type<Record<string, unknown>>().notNull().default({}),
    outputsJson: jsonb('outputs_json').$type<Record<string, unknown>>().notNull().default({}),
    validationMetaJson: jsonb('validation_meta_json').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('digital_twin_scenarios_user_twin_idx').on(t.userId, t.twinId)]
);

export const knowledgeNodes = pgTable(
  'knowledge_nodes',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    nodeKey: text('node_key').notNull(),
    nodeType: text('node_type').notNull(), // COMPANY | SUBSIDIARY | SHAREHOLDER | EXECUTIVE | INDUSTRY | SECTOR | COMMODITY | CURRENCY | MARKET_INDEX | ECONOMIC_INDICATOR | THESIS | VALUATION | STRATEGY | PORTFOLIO | RISK_FACTOR | DECISION_RECORD | EVENT | MODEL | EVIDENCE
    label: text('label').notNull(),
    entityId: text('entity_id'),
    metadataJson: jsonb('metadata_json').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('knowledge_nodes_user_key_idx').on(t.userId, t.nodeKey)]
);

export const knowledgeEdges = pgTable(
  'knowledge_edges',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    edgeKey: text('edge_key').notNull(),
    sourceNodeKey: text('source_node_key').notNull(),
    targetNodeKey: text('target_node_key').notNull(),
    relationType: text('relation_type').notNull(), // OWNS | SUBSIDIARY_OF | CONTROLLED_BY | SUPPLIES | CUSTOMER_OF | COMPETES_WITH | OPERATES_IN | EXPOSED_TO | INFLUENCED_BY | AFFECTED_BY | CORRELATED_WITH | DERIVED_FROM | SUPPORTED_BY | CONTRADICTED_BY | GENERATED_BY | USES_MODEL | DEPENDS_ON | BELONGS_TO | PART_OF | RELATED_TO | INVALIDATES | TRIGGERS
    weight: numeric('weight', { precision: 12, scale: 4 }).notNull().default('1.0000'),
    confidence: numeric('confidence', { precision: 6, scale: 4 }).notNull().default('0.8500'),
    sourceRef: text('source_ref').notNull(),
    evidence: text('evidence').notNull(),
    validFrom: date('valid_from').notNull().default('2020-01-01'),
    validTo: date('valid_to'),
    status: text('status').notNull().default('ACTIVE'), // ACTIVE | HISTORICAL | INVALIDATED
    verificationStatus: text('verification_status').notNull().default('VERIFIED'), // VERIFIED | PROVISIONAL | HYPOTHESIS
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('knowledge_edges_user_key_idx').on(t.userId, t.edgeKey),
    index('knowledge_edges_src_tgt_idx').on(t.sourceNodeKey, t.targetNodeKey),
  ]
);

export const researchWorkflows = pgTable(
  'research_workflows',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    objective: text('objective').notNull(),
    templateCode: text('template_code'),
    inputEntitiesJson: jsonb('input_entities_json').$type<string[]>().notNull().default([]),
    agentSequenceJson: jsonb('agent_sequence_json').$type<string[]>().notNull().default([]),
    toolsJson: jsonb('tools_json').$type<string[]>().notNull().default([]),
    outputFormat: text('output_format').notNull().default('INSTITUTIONAL_MEMO_ID'),
    approvalRequired: boolean('approval_required').notNull().default(true),
    isTemplate: boolean('is_template').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('research_workflows_user_idx').on(t.userId)]
);

export const researchExecutions = pgTable(
  'research_executions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    workflowId: uuid('workflow_id').references(() => researchWorkflows.id, { onDelete: 'set null' }),
    symbol: text('symbol').notNull(),
    objective: text('objective').notNull(),
    provider: text('provider').notNull(), // GEMINI_ADAPTER | GROUNDED_DETERMINISTIC
    modelId: text('model_id').notNull(),
    promptVersion: text('prompt_version').notNull().default('research-v3.0'),
    toolsCalledJson: jsonb('tools_called_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
    sourcesJson: jsonb('sources_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
    calculationsJson: jsonb('calculations_json').$type<Record<string, unknown>>().notNull().default({}),
    outputMarkdown: text('output_markdown').notNull(),
    sectionsJson: jsonb('sections_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
    validationJson: jsonb('validation_json').$type<Record<string, unknown>>().notNull().default({}),
    confidenceLabel: text('confidence_label').notNull().default('SEDANG'), // TINGGI | SEDANG | RENDAH
    confidenceBasisJson: jsonb('confidence_basis_json').$type<Record<string, unknown>>().notNull().default({}),
    auditMetaJson: jsonb('audit_meta_json').$type<Record<string, unknown>>().notNull().default({}),
    status: text('status').notNull().default('COMPLETED'), // COMPLETED | GROUNDED_FALLBACK | BLOCKED_INJECTION
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('research_executions_user_sym_idx').on(t.userId, t.symbol, t.createdAt)]
);

export const investmentDecisions = pgTable(
  'investment_decisions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    portfolioId: uuid('portfolio_id').references(() => portfolios.id, { onDelete: 'set null' }),
    symbol: text('symbol').notNull(),
    decisionType: text('decision_type').notNull(), // BUY | SELL | HOLD | TRIM | REBALANCE | WATCH
    alternativeChosen: text('alternative_chosen').notNull(), // PROCEED | CONDUCT_MORE_RESEARCH | WAIT_FOR_CATALYST | REASSESS_VALUATION | REDUCE_EXPOSURE | INCREASE_MONITORING | REJECT | PLACE_UNDER_REVIEW
    status: text('status').notNull().default('DRAFT'), // DRAFT | UNDER_RESEARCH | READY_FOR_REVIEW | APPROVED | REJECTED | ACTIVE | UNDER_REVIEW | INVALIDATED | CLOSED | ARCHIVED
    horizon: text('horizon').notNull().default('3M'), // 1W | 1M | 3M | 6M | 12M | CUSTOM
    reviewDate: date('review_date'),
    entryPrice: numeric('entry_price', { precision: 20, scale: 4 }),
    targetPrice: numeric('target_price', { precision: 20, scale: 4 }),
    expectedReturnPct: numeric('expected_return_pct', { precision: 10, scale: 4 }).notNull().default('15.0000'),
    expectedDownsidePct: numeric('expected_downside_pct', { precision: 10, scale: 4 }).notNull().default('-10.0000'),
    confidenceLevel: text('confidence_level').notNull().default('MEDIUM'), // HIGH | MEDIUM | LOW
    confidencePct: integer('confidence_pct').notNull().default(70),
    thesisStatement: text('thesis_statement').notNull(),
    evidenceFrameworkJson: jsonb('evidence_framework_json').$type<Record<string, unknown>>().notNull().default({}),
    assumptionsJson: jsonb('assumptions_json').$type<Record<string, unknown>>().notNull().default({}),
    initialSnapshotJson: jsonb('initial_snapshot_json').$type<Record<string, unknown>>().notNull(),
    attributionJson: jsonb('attribution_json').$type<Record<string, unknown>>().notNull().default({}),
    scorecardJson: jsonb('scorecard_json').$type<Record<string, unknown>>().notNull().default({}),
    outcomeJson: jsonb('outcome_json').$type<Record<string, unknown>>().notNull().default({}),
    approvalStatus: text('approval_status').notNull().default('PENDING'), // PENDING | APPROVED | REJECTED
    decidedAt: timestamp('decided_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('investment_decisions_user_sym_idx').on(t.userId, t.symbol, t.status)]
);

export const decisionRevisions = pgTable(
  'decision_revisions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    decisionId: uuid('decision_id')
      .references(() => investmentDecisions.id, { onDelete: 'cascade' })
      .notNull(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    revisionType: text('revision_type').notNull(), // CREATED | TRANSITION | OUTCOME_RECORDED | REVIEW_NOTE | SCORECARD_UPDATED
    fromStatus: text('from_status'),
    toStatus: text('to_status'),
    payloadJson: jsonb('payload_json').$type<Record<string, unknown>>().notNull().default({}),
    note: text('note').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('decision_revisions_decision_idx').on(t.decisionId, t.createdAt)]
);

export const surveillanceThresholds = pgTable(
  'surveillance_thresholds',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    category: text('category').notNull(), // MARKET | PORTFOLIO | COMPANY | STRATEGY | MODEL | MACRO_EVENT
    metricCode: text('metric_code').notNull(),
    metricLabel: text('metric_label').notNull(),
    moderateThreshold: numeric('moderate_threshold', { precision: 16, scale: 4 }).notNull(),
    highThreshold: numeric('high_threshold', { precision: 16, scale: 4 }).notNull(),
    criticalThreshold: numeric('critical_threshold', { precision: 16, scale: 4 }).notNull(),
    enabled: boolean('enabled').notNull().default(true),
    notes: text('notes'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('surveillance_thresh_user_metric_idx').on(t.userId, t.metricCode)]
);

export const surveillanceAlerts = pgTable(
  'surveillance_alerts',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    category: text('category').notNull(), // MARKET | PORTFOLIO | COMPANY | STRATEGY | MODEL | MACRO_EVENT
    entitySymbol: text('entity_symbol').notNull(),
    metricCode: text('metric_code').notNull(),
    currentValue: numeric('current_value', { precision: 16, scale: 4 }).notNull(),
    baselineValue: numeric('baseline_value', { precision: 16, scale: 4 }),
    thresholdValue: numeric('threshold_value', { precision: 16, scale: 4 }).notNull(),
    severity: text('severity').notNull(), // INFORMATIONAL | LOW | MODERATE | HIGH | CRITICAL
    detectionMethod: text('detection_method').notNull(),
    sourceRef: text('source_ref').notNull(),
    modelVersion: text('model_version').notNull().default('surv-v3.0'),
    explanation: text('explanation').notNull(),
    recommendedInvestigation: text('recommended_investigation').notNull(),
    status: text('status').notNull().default('OPEN'), // OPEN | ACKNOWLEDGED | ASSIGNED | ESCALATED | FALSE_POSITIVE | RESOLVED | REOPENED
    assignedTo: text('assigned_to'),
    falsePositive: boolean('false_positive').notNull().default(false),
    notesHistoryJson: jsonb('notes_history_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
    acknowledgedAt: timestamp('acknowledged_at', { withTimezone: true }),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('surveillance_alerts_user_status_idx').on(t.userId, t.status, t.severity)]
);

export const modelRegistryEntries = pgTable(
  'model_registry_entries',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    modelId: text('model_id').notNull(),
    name: text('name').notNull(),
    category: text('category').notNull(), // FINANCIAL | VALUATION | QUANTITATIVE | PREDICTIVE | AI
    owner: text('owner').notNull(),
    purpose: text('purpose').notNull(),
    methodology: text('methodology').notNull(),
    version: text('version').notNull(),
    codeRef: text('code_ref').notNull(),
    lifecycleStatus: text('lifecycle_status').notNull().default('PRODUCTION'), // DRAFT | DEVELOPMENT | INTERNAL_TESTING | VALIDATION_PENDING | VALIDATED | APPROVED | PRODUCTION | MONITORING | DEGRADED | SUSPENDED | RETIRED
    riskClass: text('risk_class').notNull().default('TIER_2_MODERATE'), // TIER_1_HIGH | TIER_2_MODERATE | TIER_3_LOW
    validationStatus: text('validation_status').notNull().default('VALIDATED'),
    approvalStatus: text('approval_status').notNull().default('APPROVED'),
    modelCardJson: jsonb('model_card_json').$type<Record<string, unknown>>().notNull().default({}),
    validationHistoryJson: jsonb('validation_history_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
    monitoringJson: jsonb('monitoring_json').$type<Record<string, unknown>>().notNull().default({}),
    changeLogJson: jsonb('change_log_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
    lastReviewDate: date('last_review_date'),
    nextReviewDate: date('next_review_date'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('model_registry_user_model_idx').on(t.userId, t.modelId)]
);

export const institutionalReportRuns = pgTable(
  'institutional_report_runs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    reportType: text('report_type').notNull(), // COMPANY_RESEARCH | VALUATION | QUANT_RESEARCH | PORTFOLIO | RISK | INVESTMENT_DECISION | EXECUTIVE_INTELLIGENCE
    title: text('title').notNull(),
    symbol: text('symbol'),
    portfolioId: uuid('portfolio_id').references(() => portfolios.id, { onDelete: 'set null' }),
    format: text('format').notNull().default('JSON'), // PDF | XLSX | CSV | JSON | HTML
    configJson: jsonb('config_json').$type<Record<string, unknown>>().notNull().default({}),
    reportPayloadJson: jsonb('report_payload_json').$type<Record<string, unknown>>().notNull().default({}),
    warningsJson: jsonb('warnings_json').$type<string[]>().notNull().default([]),
    sourceSnapshotJson: jsonb('source_snapshot_json').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('inst_report_runs_user_idx').on(t.userId, t.createdAt)]
);

export const learningFeedbackItems = pgTable(
  'learning_feedback_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    sourceType: text('source_type').notNull(), // DECISION_OUTCOME | VALUATION_VS_ACTUAL | EARNINGS_VS_ACTUAL | REGIME_FORECAST | RISK_FORECAST | STRATEGY_BACKTEST_VS_LIVE | QUANT_SIGNAL | RESEARCH_MEMO | USER_OVERRIDE | RISK_ALERT_FP
    decisionId: uuid('decision_id').references(() => investmentDecisions.id, { onDelete: 'set null' }),
    modelId: text('model_id'),
    entitySymbol: text('entity_symbol').notNull(),
    errorCategory: text('error_category').notNull(), // DATA_ERROR | DATA_TIMING_ERROR | INCORRECT_ASSUMPTION | MODEL_SPECIFICATION_ERROR | PARAMETER_SENSITIVITY | FORECAST_ERROR | REGIME_CHANGE | EXECUTION_ASSUMPTION_ERROR | RESEARCH_INTERPRETATION_ERROR | INCOMPLETE_EVIDENCE | UNEXPECTED_EVENT | USER_DECISION_DEVIATION
    forecastSummary: text('forecast_summary').notNull(),
    actualSummary: text('actual_summary').notNull(),
    rootCauseNote: text('root_cause_note').notNull(),
    recommendedAction: text('recommended_action').notNull(),
    targetArea: text('target_area').notNull().default('RESEARCH_CHECKLIST'),
    approvalStatus: text('approval_status').notNull().default('PENDING_REVIEW'), // PENDING_REVIEW | APPROVED | REJECTED | APPLIED
    approvedBy: text('approved_by'),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('learning_feedback_user_status_idx').on(t.userId, t.approvalStatus)]
);

export const intelligencePipelineRuns = pgTable(
  'intelligence_pipeline_runs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    triggerEventType: text('trigger_event_type').notNull(), // MACRO_RATE_HIKE | FX_SHOCK | CORPORATE_EARNINGS | COMMODITY_SHOCK | RISK_BREACH
    entitySymbol: text('entity_symbol').notNull(),
    stepsJson: jsonb('steps_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
    summaryJson: jsonb('summary_json').$type<Record<string, unknown>>().notNull().default({}),
    status: text('status').notNull().default('COMPLETED'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('intel_pipeline_runs_user_idx').on(t.userId, t.createdAt)]
);

// ============================================================================
// 15. INSTITUTIONAL DATA INTELLIGENCE CENTER (GOVERNANCE, PIT, LINEAGE, DR)
// ============================================================================

export const dataSources = pgTable(
  'data_sources',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    sourceCode: text('source_code').notNull().unique(),
    providerName: text('provider_name').notNull(),
    category: text('category').notNull(),
    integrationType: text('integration_type').notNull(),
    endpointConfig: jsonb('endpoint_config').$type<Record<string, unknown>>().notNull().default({}),
    authMethod: text('auth_method').notNull().default('NONE'),
    coverageScope: text('coverage_scope').notNull().default('IDX Equities & Indices'),
    historicalFromDate: date('historical_from_date').default('2020-01-01'),
    updateFrequency: text('update_frequency').notNull().default('DAILY_EOD'),
    reliabilityScore: numeric('reliability_score', { precision: 5, scale: 2 }).notNull().default('98.50'),
    priorityOrder: integer('priority_order').notNull().default(1),
    fallbackSourceCode: text('fallback_source_code'),
    lastSyncAt: timestamp('last_sync_at', { withTimezone: true }),
    connectionStatus: text('connection_status').notNull().default('ACTIVE'),
    errorHistoryJson: jsonb('error_history_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
    licenseRestrictions: text('license_restrictions').notNull().default('Internal Research & Portfolio Use Only'),
    isEnabled: boolean('is_enabled').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('data_sources_category_idx').on(t.category, t.priorityOrder)]
);

export const datasetRegistry = pgTable(
  'dataset_registry',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    datasetCode: text('dataset_code').notNull().unique(),
    name: text('name').notNull(),
    category: text('category').notNull(),
    canonicalTable: text('canonical_table').notNull(),
    primarySourceCode: text('primary_source_code').notNull(),
    currentVersion: integer('current_version').notNull().default(1),
    qualityStatus: text('quality_status').notNull().default('VALID'),
    freshnessStatus: text('freshness_status').notNull().default('RECENTLY_UPDATED'),
    freshnessThresholdMinutes: integer('freshness_threshold_minutes').notNull().default(1440),
    recordCount: integer('record_count').notNull().default(0),
    quarantinedCount: integer('quarantined_count').notNull().default(0),
    pitEnabled: boolean('pit_enabled').notNull().default(true),
    consumingModulesJson: jsonb('consuming_modules_json').$type<string[]>().notNull().default([]),
    metadataJson: jsonb('metadata_json').$type<Record<string, unknown>>().notNull().default({}),
    lastUpdatedAt: timestamp('last_updated_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('dataset_registry_cat_idx').on(t.category, t.qualityStatus)]
);

export const datasetVersions = pgTable(
  'dataset_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    datasetId: uuid('dataset_id')
      .references(() => datasetRegistry.id, { onDelete: 'cascade' })
      .notNull(),
    datasetCode: text('dataset_code').notNull(),
    versionNumber: integer('version_number').notNull(),
    versionTag: text('version_tag').notNull(),
    schemaHash: text('schema_hash').notNull(),
    dataHash: text('data_hash').notNull(),
    recordCount: integer('record_count').notNull().default(0),
    qualityScore: numeric('quality_score', { precision: 5, scale: 2 }).notNull().default('100.00'),
    sourceRefsJson: jsonb('source_refs_json').$type<string[]>().notNull().default([]),
    createdBy: text('created_by').notNull().default('system'),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('dataset_versions_ds_ver_idx').on(t.datasetId, t.versionNumber)]
);

export const dataIngestionJobs = pgTable(
  'data_ingestion_jobs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    jobCode: text('job_code').notNull(),
    sourceCode: text('source_code').notNull(),
    datasetCode: text('dataset_code').notNull(),
    jobMode: text('job_mode').notNull().default('SYNC'),
    status: text('status').notNull().default('COMPLETED'),
    recordsTotal: integer('records_total').notNull().default(0),
    recordsValid: integer('records_valid').notNull().default(0),
    recordsWarning: integer('records_warning').notNull().default(0),
    recordsQuarantined: integer('records_quarantined').notNull().default(0),
    recordsRejected: integer('records_rejected').notNull().default(0),
    durationMs: integer('duration_ms').notNull().default(0),
    payloadHash: text('payload_hash'),
    diagnosticsJson: jsonb('diagnostics_json').$type<Record<string, unknown>>().notNull().default({}),
    startedAt: timestamp('started_at', { withTimezone: true }).defaultNow().notNull(),
    finishedAt: timestamp('finished_at', { withTimezone: true }),
  },
  (t) => [index('data_ingestion_jobs_ds_idx').on(t.datasetCode, t.startedAt)]
);

export const dataQualityRules = pgTable(
  'data_quality_rules',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ruleCode: text('rule_code').notNull().unique(),
    name: text('name').notNull(),
    category: text('category').notNull(),
    severity: text('severity').notNull().default('CRITICAL'),
    actionOnFail: text('action_on_fail').notNull().default('QUARANTINE'),
    thresholdConfigJson: jsonb('threshold_config_json').$type<Record<string, unknown>>().notNull().default({}),
    description: text('description').notNull(),
    isEnabled: boolean('is_enabled').notNull().default(true),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('data_quality_rules_cat_idx').on(t.category, t.isEnabled)]
);

export const dataQualityResults = pgTable(
  'data_quality_results',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ruleCode: text('rule_code').notNull(),
    datasetCode: text('dataset_code').notNull(),
    entityKey: text('entity_key').notNull(),
    recordDate: text('record_date'),
    status: text('status').notNull(),
    severity: text('severity').notNull().default('WARNING'),
    details: text('details').notNull(),
    rawPayloadJson: jsonb('raw_payload_json').$type<Record<string, unknown>>().notNull().default({}),
    resolutionStatus: text('resolution_status').notNull().default('OPEN'),
    resolvedBy: text('resolved_by'),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    detectedAt: timestamp('detected_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('data_quality_results_ds_stat_idx').on(t.datasetCode, t.status, t.resolutionStatus)]
);

export const dataReconciliationRuns = pgTable(
  'data_reconciliation_runs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    runCode: text('run_code').notNull(),
    datasetCode: text('dataset_code').notNull(),
    sourceA: text('source_a').notNull(),
    sourceB: text('source_b').notNull(),
    totalCompared: integer('total_compared').notNull().default(0),
    matchedCount: integer('matched_count').notNull().default(0),
    discrepancyCount: integer('discrepancy_count').notNull().default(0),
    maxDeviationPct: numeric('max_deviation_pct', { precision: 10, scale: 4 }).notNull().default('0.0000'),
    status: text('status').notNull().default('MATCHED'),
    discrepanciesJson: jsonb('discrepancies_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
    executedBy: text('executed_by').notNull().default('system'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('data_recon_runs_ds_idx').on(t.datasetCode, t.createdAt)]
);

export const dataPointInTimeVersions = pgTable(
  'data_point_in_time_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    datasetCode: text('dataset_code').notNull(),
    entityKey: text('entity_key').notNull(),
    periodKey: text('period_key').notNull(),
    metricScope: text('metric_scope').notNull().default('FUNDAMENTAL_STATEMENT'),
    effectiveDate: date('effective_date').notNull(),
    publicationDate: date('publication_date').notNull(),
    availableAt: timestamp('available_at', { withTimezone: true }).notNull(),
    ingestionTimestamp: timestamp('ingestion_timestamp', { withTimezone: true }).defaultNow().notNull(),
    revisionTimestamp: timestamp('revision_timestamp', { withTimezone: true }).defaultNow().notNull(),
    version: integer('version').notNull().default(1),
    isLatestRevision: boolean('is_latest_revision').notNull().default(true),
    isRestated: boolean('is_restated').notNull().default(false),
    sourceCode: text('source_code').notNull(),
    lineageId: text('lineage_id').notNull(),
    payloadJson: jsonb('payload_json').$type<Record<string, unknown>>().notNull(),
  },
  (t) => [
    uniqueIndex('data_pit_ds_entity_period_ver_idx').on(t.datasetCode, t.entityKey, t.periodKey, t.version),
    index('data_pit_avail_idx').on(t.datasetCode, t.entityKey, t.availableAt),
  ]
);

export const dataRevisionHistory = pgTable(
  'data_revision_history',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    datasetCode: text('dataset_code').notNull(),
    entityKey: text('entity_key').notNull(),
    periodKey: text('period_key').notNull(),
    fieldName: text('field_name').notNull(),
    previousValue: text('previous_value'),
    newValue: text('new_value'),
    revisionType: text('revision_type').notNull(),
    revisionReason: text('revision_reason').notNull(),
    version: integer('version').notNull().default(1),
    changedBy: text('changed_by').notNull().default('system'),
    effectiveAt: timestamp('effective_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('data_rev_hist_ds_entity_idx').on(t.datasetCode, t.entityKey, t.createdAt)]
);

export const dataLineageRecords = pgTable(
  'data_lineage_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    lineageCode: text('lineage_code').notNull().unique(),
    datasetCode: text('dataset_code').notNull(),
    entityKey: text('entity_key').notNull(),
    sourceCode: text('source_code').notNull(),
    ingestionJobId: text('ingestion_job_id'),
    normalizationStage: text('normalization_stage').notNull().default('CANONICAL_SCHEMA_V1'),
    validationStatus: text('validation_status').notNull().default('VALID'),
    adjustmentVersion: text('adjustment_version').notNull().default('UNADJUSTED_OR_RAW'),
    canonicalTarget: text('canonical_target').notNull(),
    consumingModulesJson: jsonb('consuming_modules_json').$type<string[]>().notNull().default([]),
    dataHash: text('data_hash').notNull(),
    lineageChainJson: jsonb('lineage_chain_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('data_lineage_ds_entity_idx').on(t.datasetCode, t.entityKey, t.createdAt)]
);

export const corporateActionAdjustments = pgTable(
  'corporate_action_adjustments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    assetId: uuid('asset_id').references(() => assets.id, { onDelete: 'set null' }),
    symbol: text('symbol').notNull(),
    actionType: text('action_type').notNull(),
    effectiveDate: date('effective_date').notNull(),
    exDate: date('ex_date'),
    ratioFactor: numeric('ratio_factor', { precision: 16, scale: 8 }).notNull(),
    adjustmentFactor: numeric('adjustment_factor', { precision: 16, scale: 8 }).notNull(),
    cumulativeFactor: numeric('cumulative_factor', { precision: 16, scale: 8 }).notNull(),
    rawReferencePrice: numeric('raw_reference_price', { precision: 20, scale: 4 }),
    adjustedReferencePrice: numeric('adjusted_reference_price', { precision: 20, scale: 4 }),
    version: integer('version').notNull().default(1),
    status: text('status').notNull().default('APPLIED'),
    formulaNotes: text('formula_notes').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('corp_action_adj_sym_date_idx').on(t.symbol, t.effectiveDate)]
);

export const dataAccessPolicies = pgTable(
  'data_access_policies',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    policyCode: text('policy_code').notNull().unique(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    roleName: text('role_name').notNull(),
    datasetCode: text('dataset_code').notNull(),
    allowedScopesJson: jsonb('allowed_scopes_json').$type<string[]>().notNull().default(['READ']),
    piiMaskingEnabled: boolean('pii_masking_enabled').notNull().default(true),
    requireStrictAudit: boolean('require_strict_audit').notNull().default(true),
    isActive: boolean('is_active').notNull().default(true),
    updatedBy: text('updated_by').notNull().default('system'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('data_access_policies_role_ds_idx').on(t.roleName, t.datasetCode)]
);

export const backupRecords = pgTable(
  'backup_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    backupCode: text('backup_code').notNull().unique(),
    storageBackend: text('storage_backend').notNull(),
    backupFormat: text('backup_format').notNull(),
    scopeTablesJson: jsonb('scope_tables_json').$type<string[]>().notNull().default([]),
    rowCount: integer('row_count').notNull().default(0),
    sizeBytes: integer('size_bytes').notNull().default(0),
    checksumSha256: text('checksum_sha256').notNull(),
    filePath: text('file_path').notNull(),
    status: text('status').notNull().default('COMPLETED'),
    notes: text('notes'),
    createdBy: text('created_by').notNull().default('system'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('backup_records_created_idx').on(t.createdAt)]
);

export const recoveryTestRecords = pgTable(
  'recovery_test_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    backupId: uuid('backup_id')
      .references(() => backupRecords.id, { onDelete: 'cascade' })
      .notNull(),
    backupCode: text('backup_code').notNull(),
    testMode: text('test_mode').notNull().default('CHECKSUM_AND_SCHEMA_VERIFY'),
    tablesVerified: integer('tables_verified').notNull().default(0),
    rowsVerified: integer('rows_verified').notNull().default(0),
    checksumMatched: boolean('checksum_matched').notNull().default(false),
    schemaMatched: boolean('schema_matched').notNull().default(false),
    rtoMs: integer('rto_ms').notNull().default(0),
    status: text('status').notNull().default('PASSED'),
    findingsJson: jsonb('findings_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
    executedBy: text('executed_by').notNull().default('system'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('recovery_test_records_backup_idx').on(t.backupId, t.createdAt)]
);

// ============================================================================
// 16. INSTITUTIONAL RESEARCH WORKBENCH (UNIFIED EQUITY RESEARCH LIFECYCLE)
// ============================================================================

export const researchWorkspaces = pgTable(
  'research_workspaces',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    assetId: uuid('asset_id').references(() => assets.id, { onDelete: 'set null' }),
    symbol: text('symbol').notNull(),
    companyName: text('company_name').notNull(),
    exchangeCode: text('exchange_code').notNull().default('IDX'),
    sectorName: text('sector_name').notNull().default('Lainnya'),
    researchStatus: text('research_status').notNull().default('IN_PROGRESS'), // NOT_STARTED | IN_PROGRESS | UNDER_REVIEW | APPROVED | ARCHIVED
    conviction: text('conviction').notNull().default('MEDIUM'), // HIGH | MEDIUM | LOW
    rating: text('rating').notNull().default('HOLD'), // STRONG_BUY | BUY | HOLD | UNDERPERFORM | SELL
    targetPrice: numeric('target_price', { precision: 20, scale: 4 }),
    lastPrice: numeric('last_price', { precision: 20, scale: 4 }),
    dataQualityStatus: text('data_quality_status').notNull().default('VALID'),
    dataFreshnessLabel: text('data_freshness_label').notNull().default('RECENTLY_UPDATED'),
    activeVersion: integer('active_version').notNull().default(1),
    lastRunAt: timestamp('last_run_at', { withTimezone: true }).defaultNow().notNull(),
    metadataJson: jsonb('metadata_json').$type<Record<string, unknown>>().notNull().default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('research_workspaces_user_sym_idx').on(t.userId, t.symbol),
    index('research_workspaces_user_status_idx').on(t.userId, t.researchStatus),
  ]
);

export const researchSections = pgTable(
  'research_sections',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .references(() => researchWorkspaces.id, { onDelete: 'cascade' })
      .notNull(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    sectionKey: text('section_key').notNull(),
    title: text('title').notNull(),
    status: text('status').notNull().default('DRAFT'), // NOT_STARTED | DRAFT | COMPLETE | NEEDS_EVIDENCE
    summary: text('summary').notNull().default(''),
    contentJson: jsonb('content_json').$type<Record<string, unknown>>().notNull().default({}),
    evidenceCount: integer('evidence_count').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [uniqueIndex('research_sections_ws_key_idx').on(t.workspaceId, t.sectionKey)]
);

export const companyResearchSnapshots = pgTable(
  'company_research_snapshots',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .references(() => researchWorkspaces.id, { onDelete: 'cascade' })
      .notNull(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    snapshotCode: text('snapshot_code').notNull(),
    asOfDate: date('as_of_date').notNull(),
    marketCapIdr: numeric('market_cap_idr', { precision: 26, scale: 2 }),
    lastPrice: numeric('last_price', { precision: 20, scale: 4 }),
    changePct: numeric('change_pct', { precision: 10, scale: 4 }),
    workflowStepsJson: jsonb('workflow_steps_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
    governedMetaJson: jsonb('governed_meta_json').$type<Record<string, unknown>>().notNull().default({}),
    summaryJson: jsonb('summary_json').$type<Record<string, unknown>>().notNull().default({}),
    missingDataWarningsJson: jsonb('missing_data_warnings_json').$type<string[]>().notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('company_research_snaps_ws_idx').on(t.workspaceId, t.createdAt)]
);

export const businessModelAssessments = pgTable(
  'business_model_assessments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .references(() => researchWorkspaces.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    productsServicesJson: jsonb('products_services_json').$type<string[]>().notNull().default([]),
    revenueModel: text('revenue_model').notNull(),
    costStructure: text('cost_structure').notNull(),
    customerSegmentsJson: jsonb('customer_segments_json').$type<string[]>().notNull().default([]),
    geographicExposureJson: jsonb('geographic_exposure_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
    distributionChannelsJson: jsonb('distribution_channels_json').$type<string[]>().notNull().default([]),
    supplierDependencies: text('supplier_dependencies').notNull(),
    competitivePositioning: text('competitive_positioning').notNull(),
    businessCycle: text('business_cycle').notNull().default('SECULAR_GROWTH'),
    revenueConcentrationNote: text('revenue_concentration_note').notNull(),
    narrativeSummary: text('narrative_summary').notNull(),
    evidenceCategory: text('evidence_category').notNull().default('ANALYST_ASSUMPTION'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('business_model_assess_sym_idx').on(t.userId, t.symbol)]
);

export const segmentAnalysis = pgTable(
  'segment_analysis',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .references(() => researchWorkspaces.id, { onDelete: 'cascade' })
      .notNull(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    segmentType: text('segment_type').notNull().default('BUSINESS'), // BUSINESS | GEOGRAPHIC
    segmentName: text('segment_name').notNull(),
    fiscalYear: integer('fiscal_year').notNull(),
    revenueAmount: numeric('revenue_amount', { precision: 24, scale: 2 }),
    revenueSharePct: numeric('revenue_share_pct', { precision: 8, scale: 2 }).notNull(),
    yoyGrowthPct: numeric('yoy_growth_pct', { precision: 10, scale: 2 }),
    operatingMarginPct: numeric('operating_margin_pct', { precision: 10, scale: 2 }),
    capitalAllocationAmount: numeric('capital_allocation_amount', { precision: 24, scale: 2 }),
    forecastGrowthPct: numeric('forecast_growth_pct', { precision: 10, scale: 2 }),
    sourceRef: text('source_ref').notNull().default('IDX_ANNUAL_REPORT'),
    dataStatus: text('data_status').notNull().default('REPORTED'), // REPORTED | ANALYST_ESTIMATE | MISSING
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('segment_analysis_ws_yr_idx').on(t.workspaceId, t.fiscalYear)]
);

export const fundamentalScores = pgTable(
  'fundamental_scores',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .references(() => researchWorkspaces.id, { onDelete: 'cascade' })
      .notNull(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    totalScore: numeric('total_score', { precision: 6, scale: 2 }).notNull(),
    ratingLabel: text('rating_label').notNull(), // ELITE | STRONG | AVERAGE | WEAK
    weightsJson: jsonb('weights_json').$type<Record<string, number>>().notNull().default({}),
    dimensionsJson: jsonb('dimensions_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
    piotroskiFScore: integer('piotroski_f_score'),
    altmanZScore: numeric('altman_z_score', { precision: 8, scale: 2 }),
    beneishMScore: numeric('beneish_m_score', { precision: 8, scale: 2 }),
    sloanAccrual: numeric('sloan_accrual', { precision: 8, scale: 4 }),
    missingDataWarningsJson: jsonb('missing_data_warnings_json').$type<string[]>().notNull().default([]),
    calculatedAt: timestamp('calculated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('fundamental_scores_ws_idx').on(t.workspaceId, t.calculatedAt)]
);

export const valuationModelRuns = pgTable(
  'valuation_model_runs',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .references(() => researchWorkspaces.id, { onDelete: 'cascade' })
      .notNull(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    runCode: text('run_code').notNull(),
    modelFamily: text('model_family').notNull().default('MULTI_MODEL_SUITE'),
    assumptionsJson: jsonb('assumptions_json').$type<Record<string, unknown>>().notNull().default({}),
    footballFieldJson: jsonb('football_field_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
    modelsOutputJson: jsonb('models_output_json').$type<Record<string, unknown>>().notNull().default({}),
    sensitivityMatrixJson: jsonb('sensitivity_matrix_json').$type<Record<string, unknown>>().notNull().default({}),
    weightedFairValue: numeric('weighted_fair_value', { precision: 20, scale: 4 }),
    upsidePct: numeric('upside_pct', { precision: 10, scale: 2 }),
    dataSourceMetaJson: jsonb('data_source_meta_json').$type<Record<string, unknown>>().notNull().default({}),
    createdBy: text('created_by').notNull().default('analyst'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('valuation_model_runs_ws_idx').on(t.workspaceId, t.createdAt)]
);

export const thesisEvidence = pgTable(
  'thesis_evidence',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .references(() => researchWorkspaces.id, { onDelete: 'cascade' })
      .notNull(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    claim: text('claim').notNull(),
    source: text('source').notNull(),
    publicationDate: date('publication_date').notNull(),
    dataPeriod: text('data_period').notNull(),
    referencePage: text('reference_page').notNull().default('—'),
    evidenceCategory: text('evidence_category').notNull().default('VERIFIED_FACT'), // VERIFIED_FACT | CALCULATED_METRIC | ANALYST_ASSUMPTION | AI_INTERPRETATION
    confidence: text('confidence').notNull().default('HIGH'), // HIGH | MEDIUM | LOW
    verificationStatus: text('verification_status').notNull().default('VERIFIED'), // VERIFIED | PENDING | DISPUTED | STALE
    linkedSectionKey: text('linked_section_key').notNull().default('thesis'),
    notes: text('notes'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('thesis_evidence_ws_idx').on(t.workspaceId, t.verificationStatus)]
);

export const thesisRisks = pgTable(
  'thesis_risks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .references(() => researchWorkspaces.id, { onDelete: 'cascade' })
      .notNull(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    riskTitle: text('risk_title').notNull(),
    riskCategory: text('risk_category').notNull().default('COMPETITIVE'),
    probability: text('probability').notNull().default('MEDIUM'), // HIGH | MEDIUM | LOW
    impact: text('impact').notNull().default('HIGH'), // HIGH | MEDIUM | LOW
    earlyWarningIndicator: text('early_warning_indicator').notNull(),
    mitigationPlan: text('mitigation_plan').notNull(),
    status: text('status').notNull().default('ACTIVE'), // ACTIVE | MONITORED | TRIGGERED | MITIGATED
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('thesis_risks_ws_idx').on(t.workspaceId, t.status)]
);

export const catalystRecords = pgTable(
  'catalyst_records',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .references(() => researchWorkspaces.id, { onDelete: 'cascade' })
      .notNull(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    title: text('title').notNull(),
    catalystType: text('catalyst_type').notNull().default('EARNINGS'),
    expectedWindow: text('expected_window').notNull(),
    direction: text('direction').notNull().default('POSITIVE'), // POSITIVE | NEGATIVE | BINARY
    probabilityPct: integer('probability_pct').notNull().default(60),
    expectedImpactSummary: text('expected_impact_summary').notNull(),
    status: text('status').notNull().default('UPCOMING'), // UPCOMING | MATERIALIZED | DELAYED | EXPIRED
    sourceRef: text('source_ref').notNull().default('IDX_DISCLOSURE'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('catalyst_records_ws_idx').on(t.workspaceId, t.status)]
);

export const researchDebates = pgTable(
  'research_debates',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .references(() => researchWorkspaces.id, { onDelete: 'cascade' })
      .notNull(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    bullCaseJson: jsonb('bull_case_json').$type<Record<string, unknown>>().notNull().default({}),
    bearCaseJson: jsonb('bear_case_json').$type<Record<string, unknown>>().notNull().default({}),
    adjudicatorVerdictJson: jsonb('adjudicator_verdict_json').$type<Record<string, unknown>>().notNull().default({}),
    unsupportedClaimsJson: jsonb('unsupported_claims_json').$type<string[]>().notNull().default([]),
    unresolvedDisagreementsJson: jsonb('unresolved_disagreements_json').$type<string[]>().notNull().default([]),
    invalidationTriggersJson: jsonb('invalidation_triggers_json').$type<string[]>().notNull().default([]),
    consensusConviction: text('consensus_conviction').notNull().default('MEDIUM'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('research_debates_ws_idx').on(t.workspaceId, t.createdAt)]
);

export const researchVersions = pgTable(
  'research_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .references(() => researchWorkspaces.id, { onDelete: 'cascade' })
      .notNull(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    versionNumber: integer('version_number').notNull(),
    versionTag: text('version_tag').notNull(),
    researchStatus: text('research_status').notNull().default('UNDER_REVIEW'),
    snapshotHash: text('snapshot_hash').notNull(),
    thesisSummary: text('thesis_summary').notNull(),
    valuationFairValue: numeric('valuation_fair_value', { precision: 20, scale: 4 }),
    assumptionsDiffJson: jsonb('assumptions_diff_json').$type<Array<Record<string, unknown>>>().notNull().default([]),
    valuationChangeJson: jsonb('valuation_change_json').$type<Record<string, unknown>>().notNull().default({}),
    thesisChangeJson: jsonb('thesis_change_json').$type<Record<string, unknown>>().notNull().default({}),
    fullSnapshotJson: jsonb('full_snapshot_json').$type<Record<string, unknown>>().notNull().default({}),
    approvalStatus: text('approval_status').notNull().default('DRAFT'), // DRAFT | UNDER_REVIEW | APPROVED | SUPERSEDED
    approvedBy: text('approved_by'),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    handoffDecisionId: uuid('handoff_decision_id'),
    createdBy: text('created_by').notNull().default('analyst'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('research_versions_ws_ver_idx').on(t.workspaceId, t.versionNumber),
    index('research_versions_sym_idx').on(t.userId, t.symbol),
  ]
);

export const analystReportVersions = pgTable(
  'analyst_report_versions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    workspaceId: uuid('workspace_id')
      .references(() => researchWorkspaces.id, { onDelete: 'cascade' })
      .notNull(),
    userId: uuid('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    symbol: text('symbol').notNull(),
    reportTitle: text('report_title').notNull(),
    versionNumber: integer('version_number').notNull().default(1),
    format: text('format').notNull().default('JSON'), // JSON | PDF | XLSX | CSV | HTML
    reportPayloadJson: jsonb('report_payload_json').$type<Record<string, unknown>>().notNull().default({}),
    warningsJson: jsonb('warnings_json').$type<string[]>().notNull().default([]),
    markdownContent: text('markdown_content').notNull().default(''),
    createdBy: text('created_by').notNull().default('analyst'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('analyst_report_versions_ws_idx').on(t.workspaceId, t.createdAt)]
);

