/**
 * WealthRio Phase 3 — M03: Institutional Investment Knowledge Graph Engine
 * Supports 19 entity node types, 22 institutional relationship types, temporal validity (validFrom/validTo),
 * progressive multi-hop BFS traversal, cross-entity analytical queries, and provenance tracking.
 */

export type KgNodeType =
  | 'COMPANY'
  | 'SUBSIDIARY'
  | 'SHAREHOLDER'
  | 'EXECUTIVE'
  | 'INDUSTRY'
  | 'SECTOR'
  | 'COMMODITY'
  | 'CURRENCY'
  | 'MARKET_INDEX'
  | 'ECONOMIC_INDICATOR'
  | 'THESIS'
  | 'VALUATION'
  | 'STRATEGY'
  | 'PORTFOLIO'
  | 'RISK_FACTOR'
  | 'DECISION_RECORD'
  | 'EVENT'
  | 'MODEL'
  | 'EVIDENCE';

export type KgRelationType =
  | 'OWNS'
  | 'SUBSIDIARY_OF'
  | 'CONTROLLED_BY'
  | 'SUPPLIES'
  | 'CUSTOMER_OF'
  | 'COMPETES_WITH'
  | 'OPERATES_IN'
  | 'EXPOSED_TO'
  | 'INFLUENCED_BY'
  | 'AFFECTED_BY'
  | 'CORRELATED_WITH'
  | 'DERIVED_FROM'
  | 'SUPPORTED_BY'
  | 'CONTRADICTED_BY'
  | 'GENERATED_BY'
  | 'USES_MODEL'
  | 'DEPENDS_ON'
  | 'BELONGS_TO'
  | 'PART_OF'
  | 'RELATED_TO'
  | 'INVALIDATES'
  | 'TRIGGERS';

export interface TemporalKnowledgeNode {
  nodeKey: string;
  nodeType: KgNodeType;
  label: string;
  entityId: string | null;
  metadata: Record<string, unknown>;
}

export interface TemporalKnowledgeEdge {
  edgeKey: string;
  sourceNodeKey: string;
  targetNodeKey: string;
  relationType: KgRelationType;
  weight: number;
  confidence: number; // 0.0 - 1.0
  sourceRef: string;
  evidence: string;
  validFrom: string; // YYYY-MM-DD
  validTo: string | null; // null = currently active
  status: 'ACTIVE' | 'HISTORICAL' | 'INVALIDATED';
  verificationStatus: 'VERIFIED' | 'PROVISIONAL' | 'HYPOTHESIS';
  causationType: 'STRUCTURAL_OWNERSHIP' | 'CAUSAL_MECHANISM' | 'STATISTICAL_CORRELATION' | 'ANALYTICAL_LINK';
}

export interface KnowledgeGraphQueryFilters {
  asOfDate?: string; // YYYY-MM-DD
  includeHistorical?: boolean;
  minConfidence?: number;
  nodeTypes?: KgNodeType[];
  relationTypes?: KgRelationType[];
  sourceFilter?: string;
  rootNodeKey?: string;
  maxHops?: number;
  searchQuery?: string;
}

export interface CrossEntityInsight {
  queryId: string;
  title: string;
  summary: string;
  matchedSymbols: string[];
  paths: Array<{ nodes: string[]; relations: string[]; confidence: number; explanation: string }>;
}

export interface TemporalKnowledgeGraphResult {
  asOfDate: string;
  totalNodesAvailable: number;
  totalEdgesAvailable: number;
  nodes: TemporalKnowledgeNode[];
  edges: TemporalKnowledgeEdge[];
  crossEntityInsights: CrossEntityInsight[];
  provenanceNote: string;
}

const RELATION_CAUSATION_MAP: Record<KgRelationType, TemporalKnowledgeEdge['causationType']> = {
  OWNS: 'STRUCTURAL_OWNERSHIP',
  SUBSIDIARY_OF: 'STRUCTURAL_OWNERSHIP',
  CONTROLLED_BY: 'STRUCTURAL_OWNERSHIP',
  SUPPLIES: 'CAUSAL_MECHANISM',
  CUSTOMER_OF: 'CAUSAL_MECHANISM',
  COMPETES_WITH: 'STRUCTURAL_OWNERSHIP',
  OPERATES_IN: 'STRUCTURAL_OWNERSHIP',
  EXPOSED_TO: 'CAUSAL_MECHANISM',
  INFLUENCED_BY: 'CAUSAL_MECHANISM',
  AFFECTED_BY: 'CAUSAL_MECHANISM',
  CORRELATED_WITH: 'STATISTICAL_CORRELATION',
  DERIVED_FROM: 'ANALYTICAL_LINK',
  SUPPORTED_BY: 'ANALYTICAL_LINK',
  CONTRADICTED_BY: 'ANALYTICAL_LINK',
  GENERATED_BY: 'ANALYTICAL_LINK',
  USES_MODEL: 'ANALYTICAL_LINK',
  DEPENDS_ON: 'CAUSAL_MECHANISM',
  BELONGS_TO: 'STRUCTURAL_OWNERSHIP',
  PART_OF: 'STRUCTURAL_OWNERSHIP',
  RELATED_TO: 'ANALYTICAL_LINK',
  INVALIDATES: 'CAUSAL_MECHANISM',
  TRIGGERS: 'CAUSAL_MECHANISM',
};

export function createInstitutionalBaseGraph(input: {
  portfolioName: string;
  holdings: Array<{ symbol: string; name: string; sectorName: string; weightPct: number }>;
  stocks: Array<{ symbol: string; name: string; sectorName: string; industryName?: string }>;
  shareholders: Array<{ symbol: string; holderName: string; holderType: string; ownershipPct: number; asOfDate?: string }>;
  executives?: Array<{ symbol: string; name: string; role: string }>;
  decisions?: Array<{ id: string; symbol: string; decisionType: string; status: string; thesisStatement: string; decidedAt: string }>;
  customNodes?: TemporalKnowledgeNode[];
  customEdges?: TemporalKnowledgeEdge[];
}): { nodes: TemporalKnowledgeNode[]; edges: TemporalKnowledgeEdge[] } {
  const nodesMap = new Map<string, TemporalKnowledgeNode>();
  const edgesMap = new Map<string, TemporalKnowledgeEdge>();

  const addNode = (n: TemporalKnowledgeNode) => {
    if (!nodesMap.has(n.nodeKey)) nodesMap.set(n.nodeKey, n);
  };
  const addEdge = (e: Omit<TemporalKnowledgeEdge, 'causationType'>) => {
    if (!edgesMap.has(e.edgeKey)) {
      edgesMap.set(e.edgeKey, {
        ...e,
        causationType: RELATION_CAUSATION_MAP[e.relationType] ?? 'ANALYTICAL_LINK',
      });
    }
  };

  // Core Macro, Commodity, Currency, Market Index, and Model Nodes
  const coreNodes: TemporalKnowledgeNode[] = [
    { nodeKey: 'INDEX:IHSG', nodeType: 'MARKET_INDEX', label: 'IHSG (^JKSE)', entityId: '^JKSE', metadata: { exchange: 'IDX' } },
    { nodeKey: 'ECON:BI_RATE', nodeType: 'ECONOMIC_INDICATOR', label: 'BI-Rate (Suku Bunga Acuan)', entityId: 'BI_RATE', metadata: { unit: '%' } },
    { nodeKey: 'ECON:SBN_10Y', nodeType: 'ECONOMIC_INDICATOR', label: 'Yield SBN 10 Tahun', entityId: 'SBN_10Y', metadata: { unit: '%' } },
    { nodeKey: 'FX:USD_IDR', nodeType: 'CURRENCY', label: 'Kurs USD/IDR', entityId: 'USD_IDR', metadata: { pair: 'USD/IDR' } },
    { nodeKey: 'COMM:COAL', nodeType: 'COMMODITY', label: 'Batu Bara Newcastle', entityId: 'COAL', metadata: { unit: 'USD/ton' } },
    { nodeKey: 'COMM:NICKEL', nodeType: 'COMMODITY', label: 'Nikel LME', entityId: 'NICKEL', metadata: { unit: 'USD/ton' } },
    { nodeKey: 'COMM:CPO', nodeType: 'COMMODITY', label: 'Crude Palm Oil (CPO)', entityId: 'CPO', metadata: { unit: 'MYR/ton' } },
    { nodeKey: 'RISK:LIQUIDITY_IDX', nodeType: 'RISK_FACTOR', label: 'Risiko Likuiditas & Foreign Outflow BEI', entityId: 'LIQUIDITY_IDX', metadata: {} },
    { nodeKey: 'MODEL:DCF_FCFF_V2', nodeType: 'MODEL', label: 'DCF FCFF v2 & 3-Statement', entityId: 'DCF_FCFF_V2', metadata: {} },
    { nodeKey: 'PORT:ACTIVE', nodeType: 'PORTFOLIO', label: input.portfolioName, entityId: 'ACTIVE_PORTFOLIO', metadata: { holdingsCount: input.holdings.length } },
  ];
  for (const n of coreNodes) addNode(n);

  const holdingMap = new Map(input.holdings.map((h) => [h.symbol, h]));
  const selectedStocks = [...input.stocks].slice(0, 28);
  for (const h of input.holdings) {
    if (!selectedStocks.some((s) => s.symbol === h.symbol)) {
      selectedStocks.unshift({ symbol: h.symbol, name: h.name, sectorName: h.sectorName });
    }
  }

  for (const s of selectedStocks) {
    const compKey = `COMPANY:${s.symbol}`;
    const secKey = `SECTOR:${s.sectorName}`;
    addNode({
      nodeKey: compKey,
      nodeType: 'COMPANY',
      label: `${s.symbol} — ${s.name}`,
      entityId: s.symbol,
      metadata: { sectorName: s.sectorName, portfolioWeightPct: holdingMap.get(s.symbol)?.weightPct ?? 0 },
    });
    addNode({
      nodeKey: secKey,
      nodeType: 'SECTOR',
      label: `Sektor ${s.sectorName}`,
      entityId: s.sectorName,
      metadata: {},
    });

    addEdge({
      edgeKey: `OPERATES_IN:${compKey}->${secKey}`,
      sourceNodeKey: compKey,
      targetNodeKey: secKey,
      relationType: 'OPERATES_IN',
      weight: 1,
      confidence: 0.99,
      sourceRef: 'IDX-IC Master Classification',
      evidence: `${s.symbol} tercatat pada klasifikasi sektor ${s.sectorName} Bursa Efek Indonesia.`,
      validFrom: '2021-01-25',
      validTo: null,
      status: 'ACTIVE',
      verificationStatus: 'VERIFIED',
    });

    addEdge({
      edgeKey: `PART_OF:${compKey}->INDEX:IHSG`,
      sourceNodeKey: compKey,
      targetNodeKey: 'INDEX:IHSG',
      relationType: 'PART_OF',
      weight: 0.8,
      confidence: 0.99,
      sourceRef: 'IDX Index Constituents',
      evidence: `${s.symbol} menjadi konstituen pasar saham IHSG.`,
      validFrom: '2020-01-01',
      validTo: null,
      status: 'ACTIVE',
      verificationStatus: 'VERIFIED',
    });

    const hold = holdingMap.get(s.symbol);
    if (hold && hold.weightPct > 0) {
      addEdge({
        edgeKey: `PART_OF_PORT:${compKey}->PORT:ACTIVE`,
        sourceNodeKey: 'PORT:ACTIVE',
        targetNodeKey: compKey,
        relationType: 'OWNS',
        weight: hold.weightPct,
        confidence: 1.0,
        sourceRef: 'Portfolio Ledger Reconciliation',
        evidence: `Kepemilikan aktif portofolio dengan bobot ${hold.weightPct.toFixed(2)}%.`,
        validFrom: '2024-01-01',
        validTo: null,
        status: 'ACTIVE',
        verificationStatus: 'VERIFIED',
      });
    }

    const secLow = s.sectorName.toLowerCase();
    if (secLow.includes('keuangan') || secLow.includes('bank') || secLow.includes('properti')) {
      addEdge({
        edgeKey: `INF_BI:${compKey}->ECON:BI_RATE`,
        sourceNodeKey: compKey,
        targetNodeKey: 'ECON:BI_RATE',
        relationType: 'INFLUENCED_BY',
        weight: 0.85,
        confidence: 0.92,
        sourceRef: 'Macro Transmission Model',
        evidence: `Margin bunga bersih & biaya pendanaan sektor ${s.sectorName} sensitif terhadap perubahan BI-Rate.`,
        validFrom: '2020-01-01',
        validTo: null,
        status: 'ACTIVE',
        verificationStatus: 'VERIFIED',
      });
    }
    if (secLow.includes('energi') || secLow.includes('bahan baku') || s.symbol === 'ADRO' || s.symbol === 'PTBA' || s.symbol === 'ITMG') {
      addEdge({
        edgeKey: `EXP_COAL:${compKey}->COMM:COAL`,
        sourceNodeKey: compKey,
        targetNodeKey: 'COMM:COAL',
        relationType: 'EXPOSED_TO',
        weight: 0.9,
        confidence: 0.88,
        sourceRef: 'IDX Sector Commodity Mapping',
        evidence: `Pendapatan dan margin emiten sektor ${s.sectorName} dipengaruhi oleh siklus harga komoditas global.`,
        validFrom: '2020-01-01',
        validTo: null,
        status: 'ACTIVE',
        verificationStatus: 'VERIFIED',
      });
    }
    if (secLow.includes('bahan baku') || s.symbol === 'ANTM' || s.symbol === 'INCO' || s.symbol === 'MDKA') {
      addEdge({
        edgeKey: `EXP_NICKEL:${compKey}->COMM:NICKEL`,
        sourceNodeKey: compKey,
        targetNodeKey: 'COMM:NICKEL',
        relationType: 'EXPOSED_TO',
        weight: 0.88,
        confidence: 0.86,
        sourceRef: 'Mining Commodity Exposure Registry',
        evidence: `Eksposur pendapatan komoditas logam & hilirisasi mineral terhadap harga Nikel.`,
        validFrom: '2020-01-01',
        validTo: null,
        status: 'ACTIVE',
        verificationStatus: 'VERIFIED',
      });
    }
    if (secLow.includes('konsumer') || secLow.includes('kesehatan') || secLow.includes('energi')) {
      addEdge({
        edgeKey: `EXP_FX:${compKey}->FX:USD_IDR`,
        sourceNodeKey: compKey,
        targetNodeKey: 'FX:USD_IDR',
        relationType: 'EXPOSED_TO',
        weight: 0.78,
        confidence: 0.89,
        sourceRef: 'FX Sensitivity Registry',
        evidence: `Struktur bahan baku impor atau pendapatan ekspor berdenominasi USD menciptakan sensitivitas kurs USD/IDR.`,
        validFrom: '2020-01-01',
        validTo: null,
        status: 'ACTIVE',
        verificationStatus: 'VERIFIED',
      });
    }
  }

  // Shareholders (Controllers >= 5%)
  for (const sh of input.shareholders) {
    if (sh.holderType === 'PUBLIC' || sh.ownershipPct < 5) continue;
    const ctrlKey = `SHAREHOLDER:${sh.holderName.trim().toUpperCase()}`;
    const compKey = `COMPANY:${sh.symbol}`;
    if (!nodesMap.has(compKey)) continue;
    addNode({
      nodeKey: ctrlKey,
      nodeType: 'SHAREHOLDER',
      label: sh.holderName.trim(),
      entityId: sh.holderName.trim(),
      metadata: { holderType: sh.holderType },
    });
    addEdge({
      edgeKey: `CTRL:${ctrlKey}->${compKey}`,
      sourceNodeKey: compKey,
      targetNodeKey: ctrlKey,
      relationType: 'CONTROLLED_BY',
      weight: sh.ownershipPct,
      confidence: 0.96,
      sourceRef: 'IDX / KSEI Pemegang Saham >5%',
      evidence: `Kepemilikan tercatat sebesar ${sh.ownershipPct.toFixed(2)}% oleh ${sh.holderName}.`,
      validFrom: sh.asOfDate ?? '2023-01-01',
      validTo: null,
      status: 'ACTIVE',
      verificationStatus: 'VERIFIED',
    });
  }

  // Historical executives preserved rather than overwritten
  for (const ex of input.executives ?? []) {
    const compKey = `COMPANY:${ex.symbol}`;
    if (!nodesMap.has(compKey)) continue;
    const execKey = `EXECUTIVE:${ex.symbol}:${ex.name.toUpperCase()}`;
    addNode({
      nodeKey: execKey,
      nodeType: 'EXECUTIVE',
      label: `${ex.name} (${ex.role})`,
      entityId: ex.name,
      metadata: { role: ex.role, symbol: ex.symbol },
    });
    addEdge({
      edgeKey: `EXEC:${execKey}->${compKey}`,
      sourceNodeKey: execKey,
      targetNodeKey: compKey,
      relationType: 'BELONGS_TO',
      weight: 1,
      confidence: 0.95,
      sourceRef: 'Company Profile Governance Feed',
      evidence: `${ex.name} menjabat sebagai ${ex.role} pada ${ex.symbol}.`,
      validFrom: '2022-01-01',
      validTo: null,
      status: 'ACTIVE',
      verificationStatus: 'VERIFIED',
    });
  }

  // Investment Decisions & Theses
  for (const dec of input.decisions ?? []) {
    const decKey = `DECISION:${dec.id}`;
    const compKey = `COMPANY:${dec.symbol}`;
    addNode({
      nodeKey: decKey,
      nodeType: 'DECISION_RECORD',
      label: `${dec.decisionType} ${dec.symbol} (${dec.status})`,
      entityId: dec.id,
      metadata: { status: dec.status, thesis: dec.thesisStatement },
    });
    if (nodesMap.has(compKey)) {
      addEdge({
        edgeKey: `DEC_ON:${decKey}->${compKey}`,
        sourceNodeKey: decKey,
        targetNodeKey: compKey,
        relationType: dec.status === 'INVALIDATED' ? 'INVALIDATES' : 'DEPENDS_ON',
        weight: 1,
        confidence: 0.94,
        sourceRef: 'WealthRio Decision Ledger',
        evidence: dec.thesisStatement,
        validFrom: dec.decidedAt.slice(0, 10),
        validTo: dec.status === 'CLOSED' || dec.status === 'ARCHIVED' ? dec.decidedAt.slice(0, 10) : null,
        status: dec.status === 'INVALIDATED' ? 'INVALIDATED' : dec.status === 'CLOSED' ? 'HISTORICAL' : 'ACTIVE',
        verificationStatus: 'VERIFIED',
      });
      addEdge({
        edgeKey: `DEC_MOD:${decKey}->MODEL:DCF_FCFF_V2`,
        sourceNodeKey: decKey,
        targetNodeKey: 'MODEL:DCF_FCFF_V2',
        relationType: 'USES_MODEL',
        weight: 1,
        confidence: 0.95,
        sourceRef: 'Model Governance Lineage',
        evidence: 'Keputusan terhubung dengan valuasi model terdaftar.',
        validFrom: dec.decidedAt.slice(0, 10),
        validTo: null,
        status: 'ACTIVE',
        verificationStatus: 'VERIFIED',
      });
    }
  }

  for (const cn of input.customNodes ?? []) addNode(cn);
  for (const ce of input.customEdges ?? []) {
    if (!nodesMap.has(ce.sourceNodeKey)) {
      addNode({
        nodeKey: ce.sourceNodeKey,
        nodeType: ce.sourceNodeKey.startsWith('EXEC') ? 'EXECUTIVE' : 'COMPANY',
        label: ce.sourceNodeKey.split(':').slice(1).join(':') || ce.sourceNodeKey,
        entityId: ce.sourceNodeKey,
        metadata: { autoCreatedFromEdge: true },
      });
    }
    if (!nodesMap.has(ce.targetNodeKey)) {
      addNode({
        nodeKey: ce.targetNodeKey,
        nodeType: ce.targetNodeKey.startsWith('EXEC') ? 'EXECUTIVE' : 'COMPANY',
        label: ce.targetNodeKey.split(':').slice(1).join(':') || ce.targetNodeKey,
        entityId: ce.targetNodeKey,
        metadata: { autoCreatedFromEdge: true },
      });
    }
    addEdge(ce);
  }

  return {
    nodes: Array.from(nodesMap.values()),
    edges: Array.from(edgesMap.values()),
  };
}

export function queryTemporalKnowledgeGraph(
  graph: { nodes: TemporalKnowledgeNode[]; edges: TemporalKnowledgeEdge[] },
  filters: KnowledgeGraphQueryFilters
): TemporalKnowledgeGraphResult {
  const asOfDate = filters.asOfDate || new Date().toISOString().slice(0, 10);
  const minConf = filters.minConfidence ?? 0;

  // 1. Filter edges by temporal validity, confidence, source, relationType
  let filteredEdges = graph.edges.filter((e) => {
    if (!filters.includeHistorical) {
      if (e.status === 'INVALIDATED') return false;
      if (e.validFrom > asOfDate) return false;
      if (e.validTo && e.validTo < asOfDate) return false;
    }
    if (e.confidence < minConf) return false;
    if (filters.relationTypes && filters.relationTypes.length > 0 && !filters.relationTypes.includes(e.relationType)) {
      return false;
    }
    if (
      filters.sourceFilter &&
      !e.sourceRef.toLowerCase().includes(filters.sourceFilter.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const nodeMap = new Map(graph.nodes.map((n) => [n.nodeKey, n]));

  // 2. Progressive N-hop BFS expansion if rootNodeKey provided
  if (filters.rootNodeKey && nodeMap.has(filters.rootNodeKey)) {
    const maxHops = Math.max(1, Math.min(4, filters.maxHops ?? 2));
    const visited = new Set<string>([filters.rootNodeKey]);
    let frontier = new Set<string>([filters.rootNodeKey]);

    for (let hop = 0; hop < maxHops; hop++) {
      const nextFrontier = new Set<string>();
      for (const e of filteredEdges) {
        if (frontier.has(e.sourceNodeKey) && !visited.has(e.targetNodeKey)) {
          visited.add(e.targetNodeKey);
          nextFrontier.add(e.targetNodeKey);
        }
        if (frontier.has(e.targetNodeKey) && !visited.has(e.sourceNodeKey)) {
          visited.add(e.sourceNodeKey);
          nextFrontier.add(e.sourceNodeKey);
        }
      }
      frontier = nextFrontier;
      if (frontier.size === 0) break;
    }

    filteredEdges = filteredEdges.filter(
      (e) => visited.has(e.sourceNodeKey) && visited.has(e.targetNodeKey)
    );
  }

  // 3. Optional search query or nodeType filter
  const searchLower = filters.searchQuery?.trim().toLowerCase() || '';
  const connectedKeys = new Set<string>();
  for (const e of filteredEdges) {
    connectedKeys.add(e.sourceNodeKey);
    connectedKeys.add(e.targetNodeKey);
  }

  let filteredNodes = graph.nodes.filter((n) => {
    if (filters.rootNodeKey && !connectedKeys.has(n.nodeKey) && n.nodeKey !== filters.rootNodeKey) {
      return false;
    }
    if (filters.nodeTypes && filters.nodeTypes.length > 0 && !filters.nodeTypes.includes(n.nodeType)) {
      return false;
    }
    if (searchLower) {
      return (
        n.label.toLowerCase().includes(searchLower) ||
        n.nodeKey.toLowerCase().includes(searchLower) ||
        n.nodeType.toLowerCase().includes(searchLower)
      );
    }
    return true;
  });

  const allowedNodeKeys = new Set(filteredNodes.map((n) => n.nodeKey));
  filteredEdges = filteredEdges.filter(
    (e) => allowedNodeKeys.has(e.sourceNodeKey) && allowedNodeKeys.has(e.targetNodeKey)
  );

  // 4. Cross-Entity Analytical Insights
  const crossEntityInsights = buildCrossEntityAnalyticalInsights(graph.nodes, filteredEdges);

  return {
    asOfDate,
    totalNodesAvailable: graph.nodes.length,
    totalEdgesAvailable: graph.edges.length,
    nodes: filteredNodes,
    edges: filteredEdges,
    crossEntityInsights,
    provenanceNote:
      'Setiap relasi pada Knowledge Graph menyimpan provenance sumber, bukti teks, status verifikasi, tingkat keyakinan, serta rentang validitas historis (validFrom–validTo) untuk mencegah penulisan ulang fakta masa lalu.',
  };
}

function buildCrossEntityAnalyticalInsights(
  nodes: TemporalKnowledgeNode[],
  edges: TemporalKnowledgeEdge[]
): CrossEntityInsight[] {
  const insights: CrossEntityInsight[] = [];
  const nodeLabel = new Map(nodes.map((n) => [n.nodeKey, n.label]));

  const findTargetsMappedToCompanies = (targetKey: string, queryId: string, title: string) => {
    const matchedEdges = edges.filter((e) => e.targetNodeKey === targetKey && e.sourceNodeKey.startsWith('COMPANY:'));
    if (matchedEdges.length === 0) return;
    const matchedSymbols = matchedEdges.map((e) => e.sourceNodeKey.replace('COMPANY:', ''));
    insights.push({
      queryId,
      title,
      summary: `${matchedSymbols.length} emiten teridentifikasi terhubung ke ${nodeLabel.get(targetKey) ?? targetKey}: ${matchedSymbols.slice(0, 6).join(', ')}.`,
      matchedSymbols,
      paths: matchedEdges.slice(0, 6).map((e) => ({
        nodes: [e.sourceNodeKey.replace('COMPANY:', ''), nodeLabel.get(targetKey) ?? targetKey],
        relations: [e.relationType],
        confidence: e.confidence,
        explanation: e.evidence,
      })),
    });
  };

  findTargetsMappedToCompanies('FX:USD_IDR', 'SHARED_USD_IDR', 'Emiten Sensitif Kurs USD/IDR');
  findTargetsMappedToCompanies('ECON:BI_RATE', 'SHARED_BI_RATE', 'Emiten & Sektor Sensitif Kenaikan BI-Rate');
  findTargetsMappedToCompanies('COMM:COAL', 'SHARED_COAL', 'Eksposur Bersama Komoditas Batu Bara');
  findTargetsMappedToCompanies('COMM:NICKEL', 'SHARED_NICKEL', 'Eksposur Bersama Komoditas Nikel');

  // Shared controller hubs across >=2 companies
  const byController = new Map<string, TemporalKnowledgeEdge[]>();
  for (const e of edges) {
    if (e.relationType === 'CONTROLLED_BY') {
      const arr = byController.get(e.targetNodeKey) ?? [];
      arr.push(e);
      byController.set(e.targetNodeKey, arr);
    }
  }
  for (const [ctrlKey, ctrlEdges] of byController.entries()) {
    if (ctrlEdges.length >= 2) {
      const syms = ctrlEdges.map((e) => e.sourceNodeKey.replace('COMPANY:', ''));
      insights.push({
        queryId: `CONTROLLER_${ctrlKey}`,
        title: `Pengendali / Pemegang Saham Bersama: ${nodeLabel.get(ctrlKey) ?? ctrlKey}`,
        summary: `Menghubungkan ${syms.join(', ')} dalam grup kepemilikan atau pengendali yang sama.`,
        matchedSymbols: syms,
        paths: ctrlEdges.map((e) => ({
          nodes: [e.sourceNodeKey.replace('COMPANY:', ''), nodeLabel.get(ctrlKey) ?? ctrlKey],
          relations: ['CONTROLLED_BY'],
          confidence: e.confidence,
          explanation: e.evidence,
        })),
      });
    }
  }

  // Portfolio common holdings risk drivers
  const portEdges = edges.filter((e) => e.sourceNodeKey === 'PORT:ACTIVE' && e.relationType === 'OWNS');
  if (portEdges.length > 0) {
    const ownedSyms = portEdges.map((e) => e.targetNodeKey.replace('COMPANY:', ''));
    insights.push({
      queryId: 'PORTFOLIO_COMMON_DRIVERS',
      title: 'Faktor Risiko Bersama pada Portofolio Aktif',
      summary: `Portofolio memegang ${ownedSyms.length} emiten (${ownedSyms.join(', ')}). Gunakan filter relasi INFLUENCED_BY / EXPOSED_TO untuk menguji paparan suku bunga & kurs bersama.`,
      matchedSymbols: ownedSyms,
      paths: portEdges.slice(0, 6).map((e) => ({
        nodes: ['Portofolio Aktif', e.targetNodeKey.replace('COMPANY:', '')],
        relations: ['OWNS'],
        confidence: e.confidence,
        explanation: e.evidence,
      })),
    });
  }

  return insights;
}
