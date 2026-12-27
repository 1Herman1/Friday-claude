import { expect,it,vi } from 'vitest'
import { readFileSync } from 'node:fs'
import ts from '../../../../../node_modules/typescript/lib/typescript.js'
import { ApiError } from '../../../client/src/lib/api'
const source=readFileSync(new URL('../../../client/src/components/admin/orders/CdekPanel.tsx',import.meta.url),'utf8')
const exact=source.slice(source.indexOf('  const perform ='),source.indexOf('  const submitPackedOrder ='))
// Execute unchanged actual source closure with explicit state/API boundaries. No React DOM/browser claim.
function fixture(getOrder:any){
 const busy=vi.fn(),error=vi.fn(),lines=vi.fn(),updated=vi.fn()
 const js=ts.transpileModule(exact,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText
 const perform=new Function('ApiError','setBusy','setError','setErrorLines','onUpdated','order','adminGetOrder','rejectedMessages',js+'\nreturn perform;')(ApiError,busy,error,lines,updated,{id:'fixture-order'},getOrder,(e:any)=>e.details?.messages??[])
 return {perform,busy,error,lines,updated}
}
it('actual UI ApiError rejection branch refreshes DTO and keeps provider error text',async()=>{
 const dto={cdek:{state:'invalid'}};const get=vi.fn(async()=>dto),f=fixture(get)
 await f.perform('submit',async()=>{throw new ApiError(422,'CDEK_REJECTED','fixture provider error',{messages:['fixture invalid']})})
 expect(get).toHaveBeenCalledWith('fixture-order');expect(f.updated).toHaveBeenCalledWith(dto);expect(f.error).toHaveBeenCalledWith('fixture provider error');expect(f.lines).toHaveBeenCalledWith(['fixture invalid']);expect(f.busy).toHaveBeenLastCalledWith(null)
})
it('secondary refresh failure must stay handled by the actual UI action closure',async()=>{
 const f=fixture(vi.fn(async()=>{throw new Error('fixture secondary refresh failure')}))
 await expect(f.perform('submit',async()=>{throw new ApiError(422,'CDEK_REJECTED','fixture provider error')})).resolves.toBeUndefined()
})
it.each(['CDEK_REJECTED','CDEK_UNAVAILABLE'])('secondary refresh failure retains primary %s message, lines and clears busy',async(code)=>{
 const f=fixture(vi.fn(async()=>{throw new Error('fixture refresh failure')}))
 await expect(f.perform('submit',async()=>{throw new ApiError(code==='CDEK_REJECTED'?422:503,code,'fixture original provider error',{messages:['fixture first cause']})})).resolves.toBeUndefined()
 expect(f.error.mock.calls.at(-1)?.[0]).toContain('fixture original provider error')
 expect(f.error.mock.calls.at(-1)?.[0]).toContain('Не удалось обновить состояние заказа')
 expect(f.lines).toHaveBeenCalledWith(code==='CDEK_REJECTED'?['fixture first cause']:[])
 expect(f.updated).not.toHaveBeenCalled();expect(f.busy).toHaveBeenLastCalledWith(null)
})
it('actual confirmed click consumes rejected POST and secondary GET promises',async()=>{
 const clickSource=source.slice(source.indexOf('  const perform ='),source.indexOf('  const downloadPrint ='))
 const busy=vi.fn(),error=vi.fn(),lines=vi.fn(),updated=vi.fn()
 const submit=vi.fn(async()=>{throw new ApiError(422,'CDEK_REJECTED','fixture provider error',{messages:['fixture invalid']})})
 const get=vi.fn(async()=>{throw new Error('fixture refresh failure')})
 const js=ts.transpileModule(clickSource,{compilerOptions:{target:ts.ScriptTarget.ES2022}}).outputText
 const click=new Function('ApiError','setBusy','setError','setErrorLines','onUpdated','order','adminGetOrder','rejectedMessages','window','adminCdekSubmit',js+'\nreturn submitPackedOrder;')(ApiError,busy,error,lines,updated,{id:'fixture-order'},get,(e:any)=>e.details?.messages??[],{confirm:()=>true},submit)
 expect(click()).toBeUndefined()
 await new Promise(resolve=>setImmediate(resolve))
 expect(submit).toHaveBeenCalledTimes(1);expect(get).toHaveBeenCalledTimes(1)
 expect(error.mock.calls.at(-1)?.[0]).toContain('fixture provider error');expect(busy).toHaveBeenLastCalledWith(null)
 // Vitest also fails on an unhandled rejection from the void click Promise.
})
