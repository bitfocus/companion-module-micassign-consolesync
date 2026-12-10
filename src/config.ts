import type { JsonObject, SomeCompanionConfigField } from '@companion-module/base'

export type ModuleConfig = JsonObject & {
	baseUrl: string
	channelCount: number
	useCustomVariableDescriptions: boolean
	autoRefreshSeconds: number
	timeoutMs: number
}

export type ModuleSecrets = JsonObject & {
	apiKey: string
}

export function getConfigFields(): SomeCompanionConfigField[] {
	const fields: SomeCompanionConfigField[] = [
		{
			type: 'textinput',
			id: 'baseUrl',
			label: 'MicAssign base URL',
			width: 12,
			default: 'https://micassign.com',
			tooltip: 'Normally https://micassign.com. HTTPS is strongly recommended.',
		},
		{
			type: 'secret-text',
			id: 'apiKey',
			label: 'Console Sync API key',
			width: 12,
		},
		{
			type: 'number',
			id: 'channelCount',
			label: 'Channels to read',
			width: 4,
			default: 24,
			min: 1,
			max: 64,
		},
		{
			type: 'number',
			id: 'autoRefreshSeconds',
			label: 'Auto-refresh interval (seconds)',
			width: 4,
			default: 30,
			min: 0,
			max: 3600,
			tooltip: 'Set to 0 to disable automatic refresh. Values from 1 to 4 are treated as 5 seconds.',
		},
		{
			type: 'number',
			id: 'timeoutMs',
			label: 'Request timeout (milliseconds)',
			width: 4,
			default: 5000,
			min: 1000,
			max: 30000,
		},
		{
			type: 'checkbox',
			id: 'useCustomVariableDescriptions',
			label: 'Use custom variable descriptions',
			width: 12,
			default: false,
			tooltip: 'Show custom names in the variable picker. Variable IDs and values stay the same.',
		},
	]

	for (let channel = 1; channel <= 64; channel++) {
		fields.push({
			type: 'textinput',
			id: channelLabelId(channel),
			label: `Channel ${channel} label`,
			width: 6,
			default: '',
			isVisibleExpression: `$(options:useCustomVariableDescriptions) && $(options:channelCount) >= ${channel}`,
			tooltip: 'Optional name shown in the Companion variable picker. Does not change the value from MicAssign.',
		})
	}

	return fields
}

export function normalizeConfig(config: ModuleConfig): ModuleConfig {
	const labels: Record<string, string> = {}
	for (let channel = 1; channel <= 64; channel++) {
		const id = channelLabelId(channel)
		const value = config[id]
		if (typeof value === 'string') labels[id] = value.trim()
	}

	return {
		...labels,
		baseUrl: config.baseUrl?.trim() || 'https://micassign.com',
		channelCount: clampInteger(config.channelCount, 1, 64, 24),
		useCustomVariableDescriptions: config.useCustomVariableDescriptions === true,
		autoRefreshSeconds: clampInteger(config.autoRefreshSeconds, 0, 3600, 30),
		timeoutMs: clampInteger(config.timeoutMs, 1000, 30000, 5000),
	}
}

export function channelLabelId(channel: number): string {
	return `channelLabel_${channel}`
}

export function channelVariableName(config: ModuleConfig, channel: number): string {
	if (!config.useCustomVariableDescriptions) return `Channel ${channel} name`
	const customLabel = config[channelLabelId(channel)]
	return typeof customLabel === 'string' && customLabel.trim()
		? `Channel ${channel} name: ${customLabel.trim()}`
		: `Channel ${channel} name`
}

function clampInteger(value: number, min: number, max: number, fallback: number): number {
	if (!Number.isFinite(value)) return fallback
	return Math.min(max, Math.max(min, Math.trunc(value)))
}
