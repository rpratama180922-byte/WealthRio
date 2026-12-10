import type { ECharts, EChartsCoreOption } from 'echarts/core';

export type EChartsRendererType = 'canvas' | 'svg';

export interface EChartsCoreRuntime {
  init: (
    dom: HTMLElement,
    theme?: string | object | null,
    opts?: {
      renderer?: EChartsRendererType;
      devicePixelRatio?: number;
      width?: number | 'auto';
      height?: number | 'auto';
    }
  ) => ECharts;
}

let loaderPromise: Promise<EChartsCoreRuntime> | null = null;

/**
 * Dynamically loads modular ECharts core and registers only the chart types,
 * components, and renderers (Canvas + SVG) needed across WealthTerminal.
 * Keeps initial bundle splitting clean while avoiding full monolithic echarts imports.
 */
export function loadEChartsCore(): Promise<EChartsCoreRuntime> {
  if (!loaderPromise) {
    loaderPromise = Promise.all([
      import('echarts/core'),
      import('echarts/charts'),
      import('echarts/components'),
      import('echarts/renderers'),
    ]).then(([core, charts, components, renderers]) => {
      core.use([
        // Charts
        charts.LineChart,
        charts.BarChart,
        charts.PieChart,
        charts.ScatterChart,
        charts.EffectScatterChart,
        charts.HeatmapChart,
        charts.TreemapChart,
        charts.RadarChart,
        charts.CandlestickChart,
        charts.SankeyChart,
        charts.GraphChart,
        charts.BoxplotChart,
        charts.GaugeChart,
        // Components
        components.GridComponent,
        components.TooltipComponent,
        components.LegendComponent,
        components.TitleComponent,
        components.DataZoomComponent,
        components.VisualMapComponent,
        components.MarkLineComponent,
        components.MarkPointComponent,
        components.MarkAreaComponent,
        components.ToolboxComponent,
        components.RadarComponent,
        components.AxisPointerComponent,
        components.DatasetComponent,
        // Renderers
        renderers.CanvasRenderer,
        renderers.SVGRenderer,
      ]);
      return {
        init: core.init as unknown as EChartsCoreRuntime['init'],
      };
    });
  }
  return loaderPromise;
}

export type { ECharts, EChartsCoreOption };
