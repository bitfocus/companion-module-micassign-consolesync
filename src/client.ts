export type FetchLike = typeof fetch

export class MicAssignApiError extends Error {
	constructor(
		message: string,
		public readonly status?: number,
		public readonly responseBody?: string,
	) {
		super(message)
		this.name = 'MicAssignApiError'
	}
}

export class MicAssignClient {
	private readonly baseUrl: string

	constructor(
		baseUrl: string,
		private readonly apiKey: string,
		private readonly timeoutMs: number,
		private readonly fetchImpl: FetchLike = fetch,
	) {
		this.baseUrl = normalizeBaseUrl(baseUrl)
		if (!apiKey.trim()) throw new MicAssignApiError('Console Sync API key is required')
	}

	async getChannelName(channel: number): Promise<string> {
		if (!Number.isInteger(channel) || channel < 1) {
			throw new MicAssignApiError(`Invalid channel number: ${channel}`)
		}

		const response = await this.request(`/api/console-sync/channel/${channel}`)
		return (await this.readText(response)).trim()
	}

	private async request(path: string): Promise<Response> {
		let response: Response
		try {
			response = await this.fetchImpl(`${this.baseUrl}${path}`, {
				method: 'GET',
				headers: { 'X-API-Key': this.apiKey },
				signal: AbortSignal.timeout(this.timeoutMs),
			})
		} catch (error) {
			throw this.requestFailed(error)
		}

		if (!response.ok) {
			const body = truncate((await this.readText(response)).trim(), 300)
			throw new MicAssignApiError(
				`MicAssign returned HTTP ${response.status}${body ? `: ${body}` : ''}`,
				response.status,
				body,
			)
		}

		return response
	}

	private async readText(response: Response): Promise<string> {
		try {
			return await response.text()
		} catch (error) {
			throw this.requestFailed(error)
		}
	}

	private requestFailed(error: unknown): MicAssignApiError {
		return new MicAssignApiError(`MicAssign request failed: ${describeError(error, this.timeoutMs)}`)
	}
}

export function normalizeBaseUrl(value: string): string {
	let url: URL
	try {
		url = new URL(value.trim())
	} catch {
		throw new MicAssignApiError('Base URL must be a valid HTTP or HTTPS URL')
	}

	if (url.protocol !== 'http:' && url.protocol !== 'https:') {
		throw new MicAssignApiError('Base URL must use HTTP or HTTPS')
	}
	if (url.username || url.password) {
		throw new MicAssignApiError('Base URL must not contain a username or password')
	}

	url.hash = ''
	url.search = ''
	return url.toString().replace(/\/$/, '')
}

function describeError(error: unknown, timeoutMs: number): string {
	if (!(error instanceof Error)) return String(error)
	if (error.name === 'TimeoutError') return `timed out after ${timeoutMs} ms`
	// Node's fetch reports "fetch failed" and keeps the useful reason (DNS, refused, TLS) in `cause`.
	const cause = error.cause instanceof Error ? error.cause.message : undefined
	return cause && cause !== error.message ? `${error.message} (${cause})` : error.message
}

function truncate(value: string, length: number): string {
	return value.length <= length ? value : `${value.slice(0, length)}…`
}
