import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clearTimeout, setTimeout } from 'node:timers'
import { MicAssignApiError, MicAssignClient, normalizeBaseUrl } from '../dist/client.js'

function responseFetch(status, body, contentType = 'text/plain') {
	return async () => new Response(body, { status, headers: { 'content-type': contentType } })
}

test('reads the plain-text response used by the existing Generic HTTP actions', async () => {
	const names = new Map([
		['1', 'Alex'],
		['2', ''],
		['3', 'not-json-and-that-is-valid'],
	])
	const fetchStub = async (url) => new Response(names.get(String(url).split('/').at(-1)), { status: 200 })
	const client = new MicAssignClient('https://micassign.example', 'test-key', 1000, fetchStub)

	assert.equal(await client.getChannelName(1), 'Alex')
	assert.equal(await client.getChannelName(2), '')
	assert.equal(await client.getChannelName(3), 'not-json-and-that-is-valid')
})

test('sends a GET with the API key only in X-API-Key', async () => {
	let captured
	const fetchStub = async (url, options) => {
		captured = { url: String(url), options }
		return new Response('Jordan', { status: 200 })
	}
	const client = new MicAssignClient('https://micassign.example/', 'test-key', 1000, fetchStub)

	await client.getChannelName(7)
	assert.equal(captured.url, 'https://micassign.example/api/console-sync/channel/7')
	assert.equal(captured.options.method, 'GET')
	assert.deepEqual(captured.options.headers, { 'X-API-Key': 'test-key' })
})

test('reports authentication failure without exposing the API key', async () => {
	const client = new MicAssignClient(
		'https://micassign.example',
		'wrong-key',
		1000,
		responseFetch(401, 'Invalid API key'),
	)
	await assert.rejects(client.getChannelName(1), (error) => {
		assert.ok(error instanceof MicAssignApiError)
		assert.equal(error.status, 401)
		assert.match(error.message, /Invalid API key/)
		assert.doesNotMatch(error.message, /wrong-key/)
		return true
	})
})

test('reports non-JSON server errors safely', async () => {
	const client = new MicAssignClient(
		'https://micassign.example',
		'test-key',
		1000,
		responseFetch(500, 'temporary server failure', 'text/html'),
	)
	await assert.rejects(client.getChannelName(4), /HTTP 500: temporary server failure/)
})

test('times out an unresponsive request', async () => {
	const fetchStub = async (_url, options) =>
		new Promise((_resolve, reject) => {
			// AbortSignal.timeout() does not keep the Node process alive by itself.
			// A real fetch has an active socket, so keep this stub alive until abort.
			const keepAlive = setTimeout(() => {}, 1000)
			options.signal.addEventListener(
				'abort',
				() => {
					clearTimeout(keepAlive)
					reject(options.signal.reason)
				},
				{ once: true },
			)
		})
	const client = new MicAssignClient('https://micassign.example', 'test-key', 20, fetchStub)
	await assert.rejects(client.getChannelName(5), /request failed: timed out after 20 ms/i)
})

test('reports network failures safely', async () => {
	const fetchStub = async () => {
		throw new TypeError('fetch failed')
	}
	const client = new MicAssignClient('https://micassign.example', 'test-key', 100, fetchStub)
	await assert.rejects(client.getChannelName(1), /request failed: fetch failed/i)
})

test('validates channel numbers, API keys, and base URLs before requesting', async () => {
	const client = new MicAssignClient('https://micassign.example', 'test-key', 1000, responseFetch(200, 'Jordan'))
	await assert.rejects(client.getChannelName(0), /Invalid channel number/)
	assert.throws(() => new MicAssignClient('https://micassign.example', '', 1000), /API key is required/)
	assert.throws(() => normalizeBaseUrl('file:///tmp/test'), /HTTP or HTTPS/)
	assert.throws(() => normalizeBaseUrl('https://user:pass@example.com'), /username or password/)
	assert.equal(normalizeBaseUrl('https://micassign.com/'), 'https://micassign.com')
})

test('includes the underlying network reason when fetch provides one', async () => {
	const fetchStub = async () => {
		throw new TypeError('fetch failed', { cause: new Error('getaddrinfo ENOTFOUND micassign.example') })
	}
	const client = new MicAssignClient('https://micassign.example', 'test-key', 100, fetchStub)
	await assert.rejects(client.getChannelName(1), /fetch failed \(getaddrinfo ENOTFOUND micassign\.example\)/)
})
