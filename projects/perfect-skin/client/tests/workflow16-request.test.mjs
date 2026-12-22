import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readRequest} from '../src/hooks/read-request.ts'

test('pre-cancelled reads never start transport', async () => {
 const controller = new AbortController(); controller.abort()
 let calls = 0
 await assert.rejects(readRequest(async () => { calls++; return 'stale' }, controller, 100), {name:'AbortError'})
 assert.equal(calls, 0)
})
test('timeout cannot be replaced by a late successful response', async () => {
 const controller = new AbortController()
 let resolve
 const request = readRequest(() => new Promise(r => resolve = r), controller, 15)
 await assert.rejects(request, /Время ожидания/)
 resolve('late success')
 assert(controller.signal.aborted)
 await assert.rejects(request, /Время ожидания/)
})
