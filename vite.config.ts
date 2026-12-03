import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig, type Plugin } from 'vite';

/**
 * Emits GitHub Pages compatibility files (`dist/.nojekyll` and `dist/404.html`)
 * automatically whenever `vite build` completes so project-site deployments work out of the box.
 */
function githubPagesSupportPlugin(): Plugin {
  let outDir = 'dist';
  return {
    name: 'github-pages-support',
    configResolved(config) {
      outDir = config.build.outDir || 'dist';
    },
    closeBundle() {
      const resolvedOutDir = path.resolve(import.meta.dirname, outDir);
      const indexHtml = path.join(resolvedOutDir, 'index.html');
      const notFoundHtml = path.join(resolvedOutDir, '404.html');
      const noJekyll = path.join(resolvedOutDir, '.nojekyll');
      if (fs.existsSync(indexHtml)) {
        try {
          fs.copyFileSync(indexHtml, notFoundHtml);
          fs.writeFileSync(noJekyll, '');
        } catch {
          // ignore filesystem errors on read-only outputs
        }
      }
    },
  };
}

export default defineConfig(() => {
  return {
    // Relative base ensures the compiled app works at root ('/') AND under GitHub Pages subpaths ('/<repo>/')
    base: './',
    plugins: [react(), tailwindcss(), githubPagesSupportPlugin()],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
