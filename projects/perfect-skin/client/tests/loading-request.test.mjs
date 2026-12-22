import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readRequest } from '../src/hooks/read-request.ts'

test('a never-settling read becomes a retryable timeout', async()=> {
 const controller=new AbortController()
 await assert.rejects(readRequest(()=>new Promise(()=>{}),controller,25), /Время ожидания/)
 assert.equal(controller.signal.aborted,true)
})
test('cancelling a read settles even if the loader ignores abort', async()=> {
 const controller=new AbortController()
 const request=readRequest(()=>new Promise(()=>{}),controller,1000)
 controller.abort()
 await assert.rejects(request, {name:'AbortError'})
})
test('successful reads resolve without aborting the signal',async()=>{
 const controller=new AbortController()
 assert.equal(await readRequest(async()=>42,controller,1000),42)
 assert.equal(controller.signal.aborted,false)
})
