import type { ProxyTransport } from '@mercuryworkshop/proxy-transports';
import { customWispUrl } from './chain.ts';

export type TransportName = 'libcurl' | 'epoxy';

export function isMobileBrowser(browser: Navigator = navigator): boolean {
	const mobile = (
		browser as Navigator & {
			userAgentData?: { mobile?: boolean };
		}
	).userAgentData?.mobile;
	return (
		mobile === true ||
		/Android|iPhone|iPad|iPod|Mobile/i.test(browser.userAgent) ||
		(browser.platform === 'MacIntel' && browser.maxTouchPoints > 1)
	);
}

export function selectedTransport(
	stored: unknown,
	mobile = isMobileBrowser()
): TransportName {
	return mobile || stored === 'epoxy' ? 'epoxy' : 'libcurl';
}

export function proxyRegions(patreon: boolean): string[] {
	return ['tor', 'eu', 'jp', ...(patreon ? ['patreon'] : [])];
}

export function selectedWisp(
	settings: Record<string, unknown>,
	transport: TransportName,
	regions: string[],
	base: string
): string {
	const region = settings.UseSocks5;
	return (
		customWispUrl(settings.CustomWisp) ??
		base +
			(transport === 'libcurl' &&
			typeof region === 'string' &&
			regions.includes(region)
				? `${region}/`
				: '')
	);
}

export async function openTransport(
	moduleUrl: string,
	wisp: string
): Promise<ProxyTransport> {
	let Transport: new (options: { wisp: string }) => ProxyTransport;
	try {
		const mod = await import(/* @vite-ignore */ moduleUrl);
		Transport = mod.default;
	} catch (err) {
		throw new Error(
			`Failed to load transport module ${moduleUrl}: ${err instanceof Error ? err.message : String(err)}`
		);
	}
	const transport: ProxyTransport = new Transport({ wisp });
	if (typeof document !== 'undefined') {
		let onAbort: ((event: Event) => void) | null = null;
		try {
			await Promise.race([
				transport.init(),
				new Promise<never>((_resolve, reject) => {
					onAbort = (event: Event) => {
						const detail = (event as CustomEvent).detail;
						reject(
							new Error(
								`Transport WASM aborted: ${detail ? String(detail) : 'unknown error'}`
							)
						);
					};
					document.addEventListener('libcurl_abort', onAbort, { once: true });
				}),
			]);
		} finally {
			if (onAbort) {
				document.removeEventListener('libcurl_abort', onAbort);
			}
		}
	} else {
		await transport.init();
	}
	return transport;
}
