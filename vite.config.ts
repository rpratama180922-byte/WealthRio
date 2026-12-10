import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
          const pySrcDir = path.resolve(import.meta.dirname, 'python');
          const pyDistDir = path.resolve(distDir, 'python-runtime');
          const allowedModules = [
            'quant_cli.py',
            'engine_v2.py',
            'analytics_v2.py',
            'indicators.py',
            'data_pipeline.py',
            'dsl_evaluator.py',
            'quant_intelligence.py',
            'smart_money_lab.py',
            'physics_surge_engine.py',
            'backtester.py',
          ];
          if (fs.existsSync(distDir) && fs.existsSync(pySrcDir)) {
            fs.mkdirSync(pyDistDir, {recursive: true});
            for (const mod of allowedModules) {
              const srcFile = path.join(pySrcDir, mod);
              if (fs.existsSync(srcFile)) {
                fs.copyFileSync(srcFile, path.join(pyDistDir, mod));
              }
            }
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    optimizeDeps: {
      include: ['mermaid'],
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
