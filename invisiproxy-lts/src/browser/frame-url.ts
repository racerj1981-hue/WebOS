export const frameUrlPrefix = 'web:';

export function proxiedFrameUrl(stored: unknown): string | null {
	if (typeof stored !== 'string' || !stored.startsWith(frameUrlPrefix))
		return null;
	try {
		const url = new URL(stored.slice(frameUrlPrefix.length));
		return url.protocol === 'http:' || url.protocol === 'https:'
			? url.href
			: null;
	} catch {
		return null;
	}
}

export function parseOpenHashUrl(hash: unknown): string | null {
	if (typeof hash !== 'string' || !hash.startsWith('#open=')) return null;
	try {
		return proxiedFrameUrl(decodeURIComponent(hash.slice('#open='.length)));
	} catch {
		return null;
	}
}

export function toServerRelayProxyUrl(rawUrl: unknown): string | null {
	if (typeof rawUrl !== 'string') return null;
	try {
		const parsed = new URL(rawUrl.trim());
		if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')
			return null;
		const proto = parsed.protocol.slice(0, -1).toLowerCase();
		const pathname = parsed.pathname || '/';
		return `/proxy/${proto}/${parsed.host}${pathname}${parsed.search}${parsed.hash}`;
	} catch {
		return null;
	}
}

export function unwrapServerRelayProxyUrl(rawUrl: unknown): string | null {
	if (typeof rawUrl !== 'string') return null;
	const match = rawUrl.match(/\/proxy\/(https?)\/([^/?#]+)([^#]*)/i);
	if (!match) return null;
	const proto = match[1].toLowerCase();
	const host = match[2];
	const rest = match[3] || '/';
	try {
		const normalized = `${proto}://${host}${rest.startsWith('/') || rest.startsWith('?') ? rest : `/${rest}`}`;
		return new URL(normalized).href;
	} catch {
		return null;
	}
}

export interface ScramjetErrorSignals {
	hasErrorElement?: boolean;
	hasHttp404Meta?: boolean;
	title?: string;
	bodyText?: string;
}

export function isScramjetErrorSignals(signals: ScramjetErrorSignals): boolean {
	if (signals.hasErrorElement || signals.hasHttp404Meta) return true;
	const title = String(signals.title || '').trim().toLowerCase();
	const body = String(signals.bodyText || '').slice(0, 800);
	if (
		/scramjet network error|failed to load:|error code 35|ssl connect error|wisp|transport.*failed/i.test(
			body
		)
	) {
		return true;
	}
	if (
		(title === 'scramjet' || title.includes('error') || title.includes('invisiproxy')) &&
		/failed to fetch|scramjet|reload|troubleshooting|refresh the network service/i.test(body)
	) {
		return true;
	}
	return false;
}

