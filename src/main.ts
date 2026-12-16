import { InstanceBase, InstanceStatus, type SomeCompanionConfigField } from '@companion-module/base'
import { updateActions, type ActionsSchema } from './actions.js'
import { MicAssignApiError, MicAssignClient } from './client.js'
import { getConfigFields, normalizeConfig, type ModuleConfig, type ModuleSecrets } from './config.js'
import { UpgradeScripts } from './upgrades.js'
import { channelVariableId, updateVariableDefinitions } from './variables.js'

export type ModuleSchema = {
	config: ModuleConfig
	secrets: ModuleSecrets
	actions: ActionsSchema
	feedbacks: Record<string, never>
	variables: Record<string, string>
}

export { UpgradeScripts }

// How many channel requests a full refresh sends at the same time.
const MAX_CONCURRENT_REQUESTS = 6

export default class ModuleInstance extends InstanceBase<ModuleSchema> {
	config!: ModuleConfig
	private secrets!: ModuleSecrets
	private client?: MicAssignClient
	private pollTimer?: ReturnType<typeof setInterval>
	private syncInFlight?: Promise<void>
	// Incremented whenever the connection restarts or the module is destroyed, so
	// responses that arrive afterwards are discarded instead of being published.
	private generation = 0
	private lastLoggedError?: string

	constructor(internal: unknown) {
		super(internal)
	}

	async init(config: ModuleConfig, _isFirstInit: boolean, secrets: ModuleSecrets): Promise<void> {
		this.config = normalizeConfig(config)
		this.secrets = secrets
		this.updateActions()
		this.updateVariables()
		await this.restartConnection()
	}

	async destroy(): Promise<void> {
		this.generation++
		this.stopPolling()
		this.client = undefined
		this.log('debug', 'MicAssign module destroyed')
	}

	async configUpdated(config: ModuleConfig, secrets: ModuleSecrets): Promise<void> {
		const previousConfig = this.config
		const previousKey = this.secrets?.apiKey
		this.config = normalizeConfig(config)
		this.secrets = secrets
		const connectionChanged =
			previousConfig.baseUrl !== this.config.baseUrl ||
			previousConfig.channelCount !== this.config.channelCount ||
			previousConfig.autoRefreshSeconds !== this.config.autoRefreshSeconds ||
			previousConfig.timeoutMs !== this.config.timeoutMs ||
			previousKey !== secrets?.apiKey
		if (previousConfig.channelCount !== this.config.channelCount) this.updateActions()
		this.updateVariables()
		if (connectionChanged) await this.restartConnection()
	}

	getConfigFields(): SomeCompanionConfigField[] {
		return getConfigFields()
	}

	updateActions(): void {
		updateActions(this)
	}

	updateVariables(): void {
		updateVariableDefinitions(this)
	}

	async refreshAllChannels(source: 'startup' | 'poll' | 'action'): Promise<void> {
		if (this.syncInFlight) return this.syncInFlight

		const operation = this.performFullRefresh(source)
		this.syncInFlight = operation
		try {
			await operation
		} finally {
			if (this.syncInFlight === operation) this.syncInFlight = undefined
		}
	}

	async refreshChannel(channel: number): Promise<void> {
		if (!Number.isInteger(channel) || channel < 1 || channel > this.config.channelCount) {
			throw new MicAssignApiError(`Channel must be between 1 and ${this.config.channelCount}`)
		}
		const client = this.requireClient()
		const generation = this.generation
		try {
			const name = await client.getChannelName(channel)
			if (generation !== this.generation) return
			this.setVariableValues({
				[channelVariableId(channel)]: name,
				last_successful_sync: new Date().toISOString(),
				last_error: '',
			})
			this.markHealthy()
		} catch (error) {
			if (generation === this.generation) this.handleError(error, `Channel ${channel} refresh failed`)
			throw error
		}
	}

	private async restartConnection(): Promise<void> {
		const generation = ++this.generation
		this.stopPolling()
		this.syncInFlight = undefined
		this.updateStatus(InstanceStatus.Connecting)

		try {
			this.client = new MicAssignClient(this.config.baseUrl, this.secrets?.apiKey ?? '', this.config.timeoutMs)
		} catch (error) {
			this.client = undefined
			this.handleError(error, 'MicAssign configuration is invalid')
			return
		}

		try {
			await this.refreshAllChannels('startup')
		} catch {
			// The refresh method already reported a safe status and useful log message.
		}
		// A later restart or destroy() owns polling now; starting here would leave a
		// second timer running that nothing clears.
		if (generation !== this.generation) return
		this.startPolling()
	}

	private async performFullRefresh(source: 'startup' | 'poll' | 'action'): Promise<void> {
		const client = this.requireClient()
		const generation = this.generation
		const channels = Array.from({ length: this.config.channelCount }, (_, index) => index + 1)
		const results = await mapWithConcurrency(channels, MAX_CONCURRENT_REQUESTS, (channel) =>
			client.getChannelName(channel),
		)
		if (generation !== this.generation) return

		// Publish every channel that loaded, even when others failed, so one bad
		// channel does not freeze the rest.
		const values: Record<string, string> = {}
		const failedChannels: number[] = []
		let firstError: unknown
		for (let index = 0; index < results.length; index++) {
			const result = results[index]
			if (result?.status === 'fulfilled') {
				values[channelVariableId(index + 1)] = result.value
			} else {
				failedChannels.push(index + 1)
				firstError ??= result?.reason
			}
		}

		if (failedChannels.length > 0) {
			if (Object.keys(values).length > 0) this.setVariableValues(values)
			const error = firstError ?? new Error('Unknown MicAssign error')
			const label = failedChannels.length === 1 ? 'channel' : 'channels'
			this.handleError(error, `Refresh failed for ${label} ${failedChannels.join(', ')}`)
			throw error
		}

		values.last_successful_sync = new Date().toISOString()
		values.last_error = ''
		this.setVariableValues(values)
		this.markHealthy()
		if (source === 'action') this.log('info', `Refreshed ${channels.length} MicAssign channel names`)
	}

	private requireClient(): MicAssignClient {
		if (!this.client) throw new MicAssignApiError('MicAssign is not configured')
		return this.client
	}

	private startPolling(): void {
		if (!this.client || this.config.autoRefreshSeconds <= 0) return
		const seconds = Math.max(5, this.config.autoRefreshSeconds)
		this.pollTimer = setInterval(() => {
			void this.refreshAllChannels('poll').catch(() => undefined)
		}, seconds * 1000)
	}

	private stopPolling(): void {
		if (this.pollTimer) clearInterval(this.pollTimer)
		this.pollTimer = undefined
	}

	private markHealthy(): void {
		this.updateStatus(InstanceStatus.Ok)
		if (this.lastLoggedError) {
			this.log('info', 'MicAssign sync recovered')
			this.lastLoggedError = undefined
		}
	}

	private handleError(error: unknown, context: string): void {
		const message = error instanceof Error ? error.message : String(error)
		const status = error instanceof MicAssignApiError ? error.status : undefined

		if (status === 401 || status === 403) this.updateStatus(InstanceStatus.AuthenticationFailure, message)
		else if (!this.client) this.updateStatus(InstanceStatus.BadConfig, message)
		else this.updateStatus(InstanceStatus.ConnectionFailure, message)

		this.setVariableValues({ last_error: message })
		// Log each distinct failure once, so a long outage does not add a line every poll.
		const logLine = `${context}: ${message}`
		if (logLine !== this.lastLoggedError) {
			this.log('error', logLine)
			this.lastLoggedError = logLine
		}
	}
}

/** Runs `task` for every item with at most `limit` running at once; results keep the items' order. */
async function mapWithConcurrency<T, R>(
	items: readonly T[],
	limit: number,
	task: (item: T) => Promise<R>,
): Promise<PromiseSettledResult<R>[]> {
	const results: PromiseSettledResult<R>[] = new Array(items.length)
	let next = 0
	const worker = async (): Promise<void> => {
		while (next < items.length) {
			const index = next++
			try {
				results[index] = { status: 'fulfilled', value: await task(items[index] as T) }
			} catch (reason) {
				results[index] = { status: 'rejected', reason }
			}
		}
	}
	await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
	return results
}
