import type ModuleInstance from './main.js'

export type ActionsSchema = {
	refresh_all: { options: Record<string, never> }
	refresh_channel: { options: { channel: number } }
}

export function updateActions(instance: ModuleInstance): void {
	instance.setActionDefinitions({
		refresh_all: {
			name: 'Refresh all channel names',
			description: 'Read every configured channel name from MicAssign and update the module variables.',
			options: [],
			callback: async () => {
				await instance.refreshAllChannels('action')
			},
		},
		refresh_channel: {
			name: 'Refresh one channel name',
			description: 'Read one channel name from MicAssign and update its module variable.',
			options: [
				{
					type: 'number',
					id: 'channel',
					label: 'Channel number',
					default: 1,
					min: 1,
					max: instance.config.channelCount,
				},
			],
			callback: async (event) => {
				await instance.refreshChannel(event.options.channel)
			},
		},
	})
}
