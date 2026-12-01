import { defineConfig } from 'vite';
import solid from 'vite-plugin-solid';
import { finalwispDevPlugin, siteDevPlugin } from './src/builder/dev.ts';
import { siteBuildPlugin } from './src/builder/plugin.ts';
import { serverPort, serverUrl } from './src/config.ts';

export default defineConfig({
	base: serverUrl.pathname,
	publicDir: false,
	plugins: [
		siteBuildPlugin(),
		siteDevPlugin(),
		finalwispDevPlugin(),
		solid({ ssr: true }),
	],
	server: {
		host: true,
		allowedHosts: true,
		port: serverPort,
		strictPort: true,
		hmr: { path: '@vite/hmr' },
		watch: {
			ignored: [
				'**/views/dist/**',
				'**/views/dist-new/**',
				'**/dist/**',
				'**/views/compiled/**',
				'**/views/compiled-new/**',
				'**/compiled/**',
			],
		},
	},
});
