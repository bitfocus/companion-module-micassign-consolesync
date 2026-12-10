import type ModuleInstance from './main.js'
import { channelVariableName } from './config.js'

export function updateVariableDefinitions(instance: ModuleInstance): void {
	const definitions: Record<string, { name: string }> = {}
	for (let channel = 1; channel <= instance.config.channelCount; channel++) {
		definitions[channelVariableId(channel)] = { name: channelVariableName(instance.config, channel) }
	}

	definitions.last_successful_sync = { name: 'Last successful sync' }
	definitions.last_error = { name: 'Last sync error' }

	instance.setVariableDefinitions(definitions)
}

export function channelVariableId(channel: number): string {
	return `channel_${channel}_name`
}
