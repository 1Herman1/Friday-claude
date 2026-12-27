import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import Fastify from '../../../../../node_modules/fastify/fastify.js'
import { cdekAdminRoutes } from '../../src/routes/admin/cdek'
import { registerCommonSchemas } from '../../src/schemas/common'
import { adminOrderService } from '../../src/services/admin-order.service'
import { CdekOrderSync } from '../../src/services/cdek/order-sync'
import { parseCdekConfig } from '../../src/services/cdek/config'
import { setCdekSync, setCdekForTests } from '../../src/services/cdek/registry'
import { checkRole } from '../../src/middleware/check-role'
import { ApiError, errorResponse } from '../../src/lib/errors'
import { CdekUnavailableError, CdekRejectedError } from '../../src/services/cdek/http'
const boundary=vi.hoisted(()=>({find:vi.fn(),update:vi.fn(),claim:vi.fn(),load:vi.fn()}))
vi.mock('../../src/lib/db',()=>({db:{order:{findUnique:boundary.find,update:boundary.update,updateMany:boundary.claim,findUniqueOrThrow:boundary.load}}}))
const id='11111111-1111-4111-8111-111111111111', uuid='22222222-2222-4222-8222-222222222222'
const now=Date.parse('2026-12-24T09:00:00Z')
const cfg=parseCdekConfig({PS_CDEK_CLIENT_ID:'fixture',PS_CDEK_CLIENT_SECRET:'fixture',PS_CDEK_AUTO_CREATE:'off'},'offline')!
const info={uuid,number:'PS-FIXTURE',cdekNumber:null,requestState:'ACCEPTED',requestErrors:[],statuses:[]}
let row:any, app:any
const create=vi.fn(),poll=vi.fn(),lookup=vi.fn(),notify=vi.fn()
const client={createOrder:create,getOrder:poll,findOrderByNumber:lookup}
const log={info:vi.fn(),warn:vi.fn()}
let role:string|null
beforeEach(async()=>{
 vi.resetAllMocks();role='orders_manager'
 row={id,number:'PS-FIXTURE',status:'packed',paymentStatus:'paid',deliveryMethod:'cdek_pvz',
 cdekState:null,cdekUuid:null,cdekNumber:null,cdekRequestedAt:null,cdekError:null,cdekStatusCode:null,cdekStatusAt:null,
 cdekPvzCode:'FIXTURE',cdekCityCode:44,cdekTariffCode:136,deliveryAddress:null,recipientName:'Fixture',recipientPhone:'+79990000000',recipientEmail:null,
 createdAt:new Date(now),updatedAt:new Date(now),user:{name:'Fixture',phone:'+79990000000',email:null},items:[],cdekEvents:[],
 subtotal:10000,promoDiscount:0,deliveryCost:500,total:10500,bonusSpent:0,bonusDiscount:0,bonusAccrualPlanned:0,bonusAccruedAt:null,
 paidAt:new Date(now),deliveredAt:null,adminNote:null,comment:null,deliveryTrackNumber:null}
 boundary.find.mockImplementation(async()=>({...row}))
 boundary.load.mockImplementation(async()=>({...row}))
 boundary.update.mockImplementation(async({data})=>{Object.assign(row,data);return {...row}})
 boundary.claim.mockImplementation(async({where,data})=>{
  const match=where.OR?where.OR.some((part:any)=>part.cdekState===row.cdekState&&(!part.cdekRequestedAt||(row.cdekRequestedAt!==null&&row.cdekRequestedAt<part.cdekRequestedAt.lt))):where.cdekState===row.cdekState
  if(!match||where.id!==id||where.deliveryMethod&&where.deliveryMethod.not===row.deliveryMethod||where.status?.notIn.includes(row.status)||where.paymentStatus&&where.paymentStatus!==row.paymentStatus)return {count:0}
  Object.assign(row,data);return {count:1}
 })
 create.mockResolvedValue({uuid});poll.mockResolvedValue(info);lookup.mockResolvedValue(null);notify.mockResolvedValue(undefined)
 const services={config:cfg,client:client as any};setCdekForTests(services)
 setCdekSync(new CdekOrderSync({cdek:services,notifier:{onCdekProblem:notify},mail:{sendPlain:vi.fn()} as any,log,publicUrl:'',now:()=>now,sleep:async()=>{}}))
 app=Fastify({logger:false});registerCommonSchemas(app)
 app.addHook('onRequest',async(req:any)=>{if(role)req.user={id:'fixture-staff',role}})
 app.setErrorHandler((e:any,_req:any,reply:any)=>e instanceof ApiError?reply.code(e.status).send(errorResponse(e)):reply.code(500).send({error:{code:'UNEXPECTED_ERROR',message:'fixture'}}))
 await cdekAdminRoutes(app,[checkRole(['super_admin','orders_manager'])]);await app.ready()
})
afterEach(async()=>{setCdekSync(null);setCdekForTests(null);await app.close()})
const submit=(force=false)=>app.inject({method:'POST',url:`/orders/${id}/cdek`,payload:{force}})
it('independent non-transport polling error must not be reported as successful dispatch',async()=>{
 const failure=new Error('fixture internal polling error')
 poll.mockRejectedValueOnce(failure)
 const r=await submit()
 console.info('NON_TRANSPORT_POLL_OBSERVATION',JSON.stringify({status:r.statusCode,state:row.cdekState,uuid:row.cdekUuid,creates:create.mock.calls.length}))
 expect(row.cdekUuid).toBe(uuid);expect(create).toHaveBeenCalledTimes(1)
 expect(r.statusCode).not.toBe(200)
})
it('independent actual HTTP polling rejection must not become transport-unknown success',async()=>{
 const {CdekClient}=await import('../../src/services/cdek/client')
 const {CdekHttp}=await import('../../src/services/cdek/http')
 const exchanges:any[]=[]
 const fetchFixture=vi.fn(async(url:any,options:any)=>{
  const path=new URL(String(url)).pathname;exchanges.push({path,method:options.method})
  if(path.endsWith('/oauth/token'))return new Response(JSON.stringify({access_token:'fixture-token',expires_in:3600}),{status:200})
  if(options.method==='POST'&&path.endsWith('/orders'))return new Response(JSON.stringify({entity:{uuid}}),{status:200})
  if(options.method==='GET'&&path.endsWith('/orders/'+uuid))return new Response(JSON.stringify({errors:[{message:'fixture explicit GET rejection'}]}),{status:400})
  throw new Error('Unexpected fake exchange')
 })
 const actualClient=new CdekClient(new CdekHttp(cfg,fetchFixture),cfg)
 setCdekSync(new CdekOrderSync({cdek:{config:cfg,client:actualClient},notifier:{onCdekProblem:notify},mail:{sendPlain:vi.fn()} as any,log,publicUrl:'',now:()=>now,sleep:async()=>{}}))
 const r=await submit()
 console.info('HTTP_REJECTED_POLL_OBSERVATION',JSON.stringify({status:r.statusCode,state:row.cdekState,uuid:row.cdekUuid,exchanges,warnings:log.warn.mock.calls}))
 expect(row.cdekUuid).toBe(uuid)
 expect(exchanges.filter(x=>x.method==='POST'&&x.path.endsWith('/orders'))).toHaveLength(1)
 expect(r.statusCode).not.toBe(200)
})

// External boundaries use flexible fixture records; production route, sync, DTO and HTTP stay real.
async function assertSavedFailure(status: number) {
 const r=await submit()
 expect(r.statusCode).toBe(status)
 expect(r.json().error.code).toBe('CDEK_UNAVAILABLE')
 expect(r.body).not.toContain('private fixture')
 expect(row.cdekState).toBe('accepted');expect(row.cdekUuid).toBe(uuid)
 expect(row.cdekNumber).toBeNull();expect(row.cdekError).toBeNull()
 expect(row.status).toBe('packed');expect(row.paymentStatus).toBe('paid')
 expect(notify).not.toHaveBeenCalled();expect(create).toHaveBeenCalledTimes(1)
 expect(poll).toHaveBeenCalledTimes(1)
}
it.each(['network','timeout'] as const)('only %s preserves unknown accepted outcome',async(reason)=>{
 poll.mockRejectedValueOnce(new CdekUnavailableError(reason))
 const r=await submit()
 expect(r.statusCode).toBe(200);expect(r.json().cdek).toMatchObject({state:'accepted',uuid,number:null})
 expect((await submit()).statusCode).toBe(200);expect(create).toHaveBeenCalledTimes(1)
 expect(poll).toHaveBeenCalledTimes(1);expect(notify).not.toHaveBeenCalled()
})
it.each(['http_5xx','bad_response','too_large','circuit_open'] as const)('%s lookup failure is non-success without INVALID or recovery create',async(reason)=>{
 poll.mockRejectedValueOnce(new CdekUnavailableError(reason))
 await assertSavedFailure(503)
})
it.each([400,401,403,404])('rejected GET %s is not shipment INVALID',async(status)=>{
 poll.mockRejectedValueOnce(new CdekRejectedError(status,['private fixture provider details']))
 await assertSavedFailure(503)
})
it.each([
 new CdekUnavailableError('bad_response',200),new CdekUnavailableError('http_5xx',503),
 new CdekRejectedError(400,['private fixture rejection']),new Error('private fixture programming error'),
])('polling preserves exact primary cause: %s',async(failure)=>{
 poll.mockRejectedValueOnce(failure)
 const sync=(await import('../../src/services/cdek/registry')).getCdekSync()!
 if(failure instanceof CdekUnavailableError || failure instanceof CdekRejectedError) {
  await expect(sync.submit(id,'manager')).rejects.toMatchObject({status:503,code:'CDEK_UNAVAILABLE',cause:failure})
 } else await expect(sync.submit(id,'manager')).rejects.toBe(failure)
 expect(row.cdekUuid).toBe(uuid);expect(row.cdekState).toBe('accepted');expect(create).toHaveBeenCalledTimes(1)
 expect(log.info).not.toHaveBeenCalledWith(expect.anything(),'СДЭК: заказ передан')
})
it('unexpected polling Error returns 500 without leaking its private message',async()=>{
 poll.mockRejectedValueOnce(new Error('private fixture programming error'))
 const r=await submit();expect(r.statusCode).toBe(500);expect(r.body).not.toContain('private fixture')
 expect(row.cdekState).toBe('accepted');expect(row.cdekUuid).toBe(uuid);expect(create).toHaveBeenCalledTimes(1)
 expect(notify).not.toHaveBeenCalled()
})
it.each(['network','timeout','400','401','403','404','503','malformed','schema','too_large'])(
 'actual HTTP/client fake GET boundary: %s',async(kind)=>{
 const {CdekClient}=await import('../../src/services/cdek/client')
 const {CdekHttp}=await import('../../src/services/cdek/http')
 const exchanges:any[]=[]
 const fetchFixture=vi.fn(async(url:any,options:any)=>{
  const path=new URL(String(url)).pathname;exchanges.push({path,method:options.method})
  if(path.endsWith('/oauth/token'))return new Response(JSON.stringify({access_token:'fixture-token',expires_in:3600}),{status:200})
  if(options.method==='POST'&&path.endsWith('/orders'))return new Response(JSON.stringify({entity:{uuid}}),{status:200})
  if(options.method!=='GET'||!path.endsWith('/orders/'+uuid))throw new Error('unexpected fixture exchange')
  if(kind==='network')throw new TypeError('private fixture connection failure')
  if(kind==='timeout')throw Object.assign(new Error('private fixture abort'),{name:'AbortError'})
  if(kind==='malformed')return new Response('{bad json',{status:200})
  if(kind==='schema')return new Response(JSON.stringify({entity:{uuid:123}}),{status:200})
  if(kind==='too_large')return new Response('fixture',{status:200,headers:{'content-length':'1000001'}})
  return new Response(JSON.stringify({errors:[{message:'private fixture GET rejection'}]}),{status:Number(kind)})
 })
 const actualClient=new CdekClient(new CdekHttp(cfg,fetchFixture),cfg)
 setCdekSync(new CdekOrderSync({cdek:{config:cfg,client:actualClient},notifier:{onCdekProblem:notify},mail:{sendPlain:vi.fn()} as any,log,publicUrl:'',now:()=>now,sleep:async()=>{}}))
 const r=await submit()
 expect(r.statusCode).toBe(kind==='network'||kind==='timeout'?200:503)
 expect(r.body).not.toContain('private fixture')
 expect(row.cdekState).toBe('accepted');expect(row.cdekUuid).toBe(uuid);expect(row.cdekNumber).toBeNull();expect(row.cdekError).toBeNull()
 expect(row.status).toBe('packed');expect(row.paymentStatus).toBe('paid');expect(notify).not.toHaveBeenCalled()
 expect(exchanges.filter(x=>x.method==='POST'&&x.path.endsWith('/orders'))).toHaveLength(1)
 expect(exchanges.filter(x=>x.method==='GET')).toHaveLength(kind==='401'?2:1)
 expect(exchanges.some(x=>x.method==='DELETE')).toBe(false)
})
it('WAITING continues polling until number, without another create',async()=>{
 poll.mockResolvedValueOnce({...info,requestState:'WAITING'}).mockResolvedValueOnce({...info,requestState:'SUCCESSFUL',cdekNumber:'FIXTURE-TRACK'})
 const r=await submit();expect(r.statusCode).toBe(200);expect(r.json().cdek).toMatchObject({state:'created',uuid,number:'FIXTURE-TRACK'})
 expect(poll).toHaveBeenCalledTimes(2);expect(create).toHaveBeenCalledTimes(1)
})
it('exhausted WAITING stays accepted without claiming a number',async()=>{
 poll.mockResolvedValue({...info,requestState:'WAITING'})
 const r=await submit();expect(r.statusCode).toBe(200);expect(r.json().cdek).toMatchObject({state:'accepted',uuid,number:null})
 expect(poll.mock.calls.length).toBeGreaterThan(1);expect(create).toHaveBeenCalledTimes(1)
})
