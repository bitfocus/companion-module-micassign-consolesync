import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { setImmediate as nextTick } from 'node:timers/promises'
import { InstanceStatus } from '@companion-module/base'
import ModuleInstance from '../dist/main.js'

// Lifecycle tests drive the real module class through a minimal fake Companion
// context. HTTP responses are stubbed, so these do not prove live Companion behavior.

// The client captures fetch when it is created, so route every request through a
// handler that each test can replace.
let handler = async () => new Response('', { status: 200 })
globalThis.fetch = (...args) => handler(...args)

afterEach(() => {
	handler = async () => new Response('', { status: 200 })
})

function createContext() {
	return {
		id: 'test-connection',
		label: 'MicAssign',
		_isInstanceContext: true,
		statuses: [],
		values: {},
		variableDefinitions: {},
		actionDefinitions: {},
		updateStatus(status, message) {
			this.statuses.push({ status, message })
		},
		setVariableValues(values) {
			Object.assign(this.values, values)
		},
		setVariableDefinitions(definitions) {
			this.variableDefinitions = definitions
		},
		setActionDefinitions(definitions) {
			this.actionDefinitions = definitions
		},
	}
}

function lastStatus(context) {
	return context.statuses.at(-1)?.status
}

function config(overrides = {}) {
	return {
		baseUrl: 'https://micassign.example',
		channelCount: 3,
		autoRefreshSeconds: 0,
		timeoutMs: 1000,
		useCustomVariableDescriptions: false,
		...overrides,
	}
}

function channelFrom(url) {
	return Number(String(url).split('/').at(-1))
}

async function startModule(names, overrides) {
	handler = async (url) => new Response(names[channelFrom(url) - 1] ?? '', { status: 200 })
	const context = createContext()
	const instance = new ModuleInstance(context)
	await instance.init(config(overrides), true, { apiKey: 'test-key' })
	return { context, instance }
}

test('startup publishes every channel name, including valid empty names', async () => {
	const { context, instance } = await startModule(['Alex', '', 'Pack 3'])

	assert.equal(context.values.channel_1_name, 'Alex')
	assert.equal(context.values.channel_2_name, '')
	assert.equal(context.values.channel_3_name, 'Pack 3')
	assert.equal(context.values.last_error, '')
	assert.ok(context.values.last_successful_sync)
	assert.equal(lastStatus(context), InstanceStatus.Ok)
	assert.deepEqual(Object.keys(context.variableDefinitions).sort(), [
		'channel_1_name',
		'channel_2_name',
		'channel_3_name',
		'last_error',
		'last_successful_sync',
	])
	assert.deepEqual(Object.keys(context.actionDefinitions).sort(), ['refresh_all', 'refresh_channel'])
	await instance.destroy()
})

test('a partial failure still publishes the channels that loaded', async () => {
	const { context, instance } = await startModule(['Alex', 'Jordan', 'Pack 3'])
	const lastSync = context.values.last_successful_sync

	handler = async (url) =>
		channelFrom(url) === 2
			? new Response('temporary failure', { status: 500 })
			: new Response('Changed', { status: 200 })
	await assert.rejects(instance.refreshAllChannels('action'), /HTTP 500/)

	assert.equal(context.values.channel_1_name, 'Changed')
	assert.equal(context.values.channel_2_name, 'Jordan')
	assert.equal(context.values.channel_3_name, 'Changed')
	assert.equal(context.values.last_successful_sync, lastSync)
	assert.match(context.values.last_error, /HTTP 500/)
	assert.equal(lastStatus(context), InstanceStatus.ConnectionFailure)
	await instance.destroy()
})

test('a full refresh limits how many requests run at once', async () => {
	let active = 0
	let peak = 0
	handler = async () => {
		active++
		peak = Math.max(peak, active)
		await nextTick()
		active--
		return new Response('Name', { status: 200 })
	}
	const context = createContext()
	const instance = new ModuleInstance(context)
	await instance.init(config({ channelCount: 24 }), true, { apiKey: 'test-key' })

	assert.ok(peak > 1, `expected parallel requests, saw ${peak}`)
	assert.ok(peak <= 6, `expected at most 6 requests at once, saw ${peak}`)
	assert.equal(context.values.channel_24_name, 'Name')
	await instance.destroy()
})

test('overlapping restarts leave no polling timer running after destroy', async () => {
	const realSetInterval = globalThis.setInterval
	const realClearInterval = globalThis.clearInterval
	const live = new Set()
	globalThis.setInterval = (...args) => {
		const timer = realSetInterval(...args)
		live.add(timer)
		return timer
	}
	globalThis.clearInterval = (timer) => {
		live.delete(timer)
		return realClearInterval(timer)
	}
	try {
		let release
		const firstResponse = new Promise((resolve) => {
			release = resolve
		})
		handler = async () => {
			await firstResponse
			return new Response('Old', { status: 200 })
		}
		const context = createContext()
		const instance = new ModuleInstance(context)
		const firstInit = instance.init(config({ autoRefreshSeconds: 30 }), true, { apiKey: 'test-key' })

		handler = async () => new Response('New', { status: 200 })
		await instance.configUpdated(config({ autoRefreshSeconds: 30, baseUrl: 'https://new.example' }), {
			apiKey: 'test-key',
		})
		release()
		await firstInit

		assert.equal(live.size, 1)
		await instance.destroy()
		assert.equal(live.size, 0)
	} finally {
		for (const timer of live) realClearInterval(timer)
		globalThis.setInterval = realSetInterval
		globalThis.clearInterval = realClearInterval
	}
})

test('authentication errors set the authentication failure status', async () => {
	handler = async () => new Response('Invalid API key', { status: 401 })
	const context = createContext()
	const instance = new ModuleInstance(context)
	await instance.init(config(), true, { apiKey: 'wrong-key' })

	assert.equal(lastStatus(context), InstanceStatus.AuthenticationFailure)
	assert.doesNotMatch(context.values.last_error, /wrong-key/)
	await instance.destroy()
})

test('a missing API key reports bad configuration without sending requests', async () => {
	let requests = 0
	handler = async () => {
		requests++
		return new Response('', { status: 200 })
	}
	const context = createContext()
	const instance = new ModuleInstance(context)
	await instance.init(config(), true, {})

	assert.equal(requests, 0)
	assert.equal(lastStatus(context), InstanceStatus.BadConfig)
	assert.match(context.values.last_error, /API key is required/)
	await instance.destroy()
})

test('refresh one channel updates only that channel', async () => {
	const { context, instance } = await startModule(['Alex', 'Jordan', 'Pack 3'])

	handler = async () => new Response('Updated', { status: 200 })
	await instance.refreshChannel(2)

	assert.equal(context.values.channel_1_name, 'Alex')
	assert.equal(context.values.channel_2_name, 'Updated')
	await assert.rejects(instance.refreshChannel(4), /between 1 and 3/)
	await instance.destroy()
})

test('a refresh that finishes after reconfiguration does not publish stale names', async () => {
	const { context, instance } = await startModule(['Alex', 'Jordan', 'Pack 3'])

	let releaseOld
	const oldResponse = new Promise((resolve) => {
		releaseOld = resolve
	})
	handler = async () => {
		await oldResponse
		return new Response('From old server', { status: 200 })
	}
	const staleRefresh = instance.refreshAllChannels('action')

	handler = async () => new Response('From new server', { status: 200 })
	await instance.configUpdated(config({ baseUrl: 'https://new.example' }), { apiKey: 'test-key' })
	releaseOld()
	await staleRefresh

	assert.equal(context.values.channel_1_name, 'From new server')
	assert.equal(context.values.channel_3_name, 'From new server')
	await instance.destroy()
})

test('changing the channel count updates variables and the action range', async () => {
	const { context, instance } = await startModule(['A', 'B', 'C', 'D', 'E'])

	await instance.configUpdated(config({ channelCount: 5 }), { apiKey: 'test-key' })

	assert.ok('channel_5_name' in context.variableDefinitions)
	assert.equal(context.values.channel_5_name, 'E')
	assert.equal(context.actionDefinitions.refresh_channel.options[0].max, 5)
	await instance.destroy()
})

test('custom descriptions change variable names without a new request', async () => {
	const { context, instance } = await startModule(['A', 'B', 'C'])
	let requests = 0
	handler = async () => {
		requests++
		return new Response('', { status: 200 })
	}

	await instance.configUpdated(config({ useCustomVariableDescriptions: true, channelLabel_2: 'Bodypack 2' }), {
		apiKey: 'test-key',
	})

	assert.equal(requests, 0)
	assert.equal(context.variableDefinitions.channel_2_name.name, 'Channel 2 name: Bodypack 2')
	assert.equal(context.values.channel_2_name, 'B')
	await instance.destroy()
})
