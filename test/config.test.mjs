import assert from 'node:assert/strict'
import { test } from 'node:test'
import { channelVariableName, getConfigFields, normalizeConfig } from '../dist/config.js'

const baseConfig = {
	baseUrl: 'https://micassign.com',
	channelCount: 24,
	autoRefreshSeconds: 30,
	timeoutMs: 5000,
}

test('custom descriptions are off by default and preserve entered text', () => {
	const config = normalizeConfig({ ...baseConfig, channelLabel_6: ' Bodypack 6 ' })
	assert.equal(config.useCustomVariableDescriptions, false)
	assert.equal(config.channelLabel_6, 'Bodypack 6')
	assert.equal(channelVariableName(config, 6), 'Channel 6 name')
})

test('enabled custom descriptions only change the variable display name', () => {
	const config = normalizeConfig({
		...baseConfig,
		useCustomVariableDescriptions: true,
		channelLabel_6: 'Bodypack 6',
	})
	assert.equal(channelVariableName(config, 6), 'Channel 6 name: Bodypack 6')
	assert.equal(channelVariableName(config, 7), 'Channel 7 name')
})

test('channel text fields are visible only with the toggle and matching channel count', () => {
	const fields = getConfigFields()
	assert.equal(fields.find((field) => field.id === 'useCustomVariableDescriptions')?.default, false)
	assert.equal(
		fields.find((field) => field.id === 'channelLabel_6')?.isVisibleExpression,
		'$(options:useCustomVariableDescriptions) && $(options:channelCount) >= 6',
	)
})
