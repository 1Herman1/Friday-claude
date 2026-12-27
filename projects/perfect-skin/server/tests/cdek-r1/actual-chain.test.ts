import { beforeEach, afterEach, expect, it, vi } from 'vitest'
import Fastify from 'fastify'
import { cdekAdminRoutes } from '../../src/routes/admin/cdek'
import { registerCommonSchemas } from '../../src/schemas/common'
import { adminOrderService } from '../../src/services/admin-order.service'
import { CdekOrderSync } from '../../src/services/cdek/order-sync'
import { parseCdekConfig } from '../../src/services/cdek/config'
import { setCdekSync, setCdekForTests } from '../../src/services/cdek/registry'
import { checkRole } from '../../src/middleware/check-role'
import { ApiError, errorResponse } from '../../src/lib/errors'
import { CdekUnavailableError } from '../../src/services/cdek/http'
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
it('real admin service and real schema serialize initial and repeated accepted UUID',async()=>{
 const first=await submit(),second=await submit()
 for(const r of [first,second]){expect(r.statusCode).toBe(200);expect(r.json()).toMatchObject({id,number:row.number,total:10500,cdek:{uuid,state:'accepted',enabled:true,canSubmit:false,awaitingPayment:false,history:[]}});expect(r.json().createdAt).toBe(new Date(now).toISOString())}
 expect(create).toHaveBeenCalledTimes(1)
})
it('real stored created DTO retains track, status, errors, history and dates on repeat',async()=>{
 Object.assign(row,{cdekState:'created',cdekUuid:uuid,cdekNumber:'FIXTURE-TRACK',deliveryTrackNumber:'FIXTURE-TRACK',cdekStatusName:'Fixture carrier',cdekStatusAt:new Date(now),cdekEvents:[{code:'CREATED',name:'Fixture',city:null,occurredAt:new Date(now)}]})
 const r=await submit();expect(r.statusCode).toBe(200);expect(r.json().cdek).toMatchObject({state:'created',uuid,number:'FIXTURE-TRACK',statusAt:new Date(now).toISOString(),history:[{code:'CREATED',occurredAt:new Date(now).toISOString()}]});expect(create).not.toHaveBeenCalled()
})
it.each(['pending','failed','refunded'])('payment gate remains enforced on saved accepted shipment: %s',async(paymentStatus)=>{
 Object.assign(row,{paymentStatus,cdekState:'accepted',cdekUuid:uuid})
 const r=await submit();console.info('PAYMENT_OBSERVATION',JSON.stringify({paymentStatus,status:r.statusCode,cdek:r.json().cdek,creates:create.mock.calls.length}));expect(r.statusCode).toBe(409);expect(r.json().cdek).toBeUndefined();expect(create).not.toHaveBeenCalled()
})
it.each([null,'customer','products_manager','content_manager'])('saved shipment remains protected for role %s',async(r)=>{
 role=r;Object.assign(row,{cdekState:'accepted',cdekUuid:uuid});const res=await submit();expect(res.statusCode).toBe(r===null?401:403);expect(res.json().cdek).toBeUndefined();expect(boundary.find).not.toHaveBeenCalled()
})
it.each(['cancelled','delivered'])('saved shipment remains ineligible for terminal status %s',async(status)=>{
 Object.assign(row,{status,cdekState:'accepted',cdekUuid:uuid});expect((await submit()).statusCode).toBe(409);expect(create).not.toHaveBeenCalled()
})
it('saved pickup shipment remains ineligible',async()=>{
 Object.assign(row,{deliveryMethod:'pickup',cdekState:'accepted',cdekUuid:uuid});expect((await submit()).statusCode).toBe(409)
})
it('super_admin explicit unpaid exception and orders_manager force prohibition preserved',async()=>{
 row.paymentStatus='pending';expect((await submit(true)).statusCode).toBe(403);role='super_admin';expect((await submit(true)).statusCode).toBe(200);expect(create).toHaveBeenCalledTimes(1)
})
it('initial INVALID persists UUID and error and returns 422 through real serializer',async()=>{
 poll.mockResolvedValueOnce({...info,requestState:'INVALID',requestErrors:['fixture invalid']})
 const r=await submit();expect(r.statusCode).toBe(422);expect(r.json().error).toMatchObject({code:'CDEK_REJECTED',details:{messages:['fixture invalid']}})
 const dto=await adminOrderService.getOrder(id);expect(dto.cdek).toMatchObject({uuid,state:'invalid',error:'fixture invalid'});expect(create).toHaveBeenCalledTimes(1)
})
it('known INVALID followed by notifier failure must not report successful dispatch',async()=>{
 poll.mockResolvedValueOnce({...info,requestState:'INVALID',requestErrors:['fixture invalid']});notify.mockRejectedValueOnce(new Error('fixture notifier failure'))
 const r=await submit();console.info('INVALID_SECONDARY_OBSERVATION',JSON.stringify({status:r.statusCode,state:row.cdekState,uuid:row.cdekUuid,error:row.cdekError,creates:create.mock.calls.length}));expect(r.statusCode).toBe(422);expect(row.cdekState).toBe('invalid');expect(row.cdekUuid).toBe(uuid)
})
it('timeout retains uncertain creating claim and retry does not create twice',async()=>{
 create.mockRejectedValueOnce(new CdekUnavailableError('fixture timeout'));expect((await submit()).statusCode).toBe(503);expect((await submit()).statusCode).toBe(409);expect(create).toHaveBeenCalledTimes(1);expect(row.cdekState).toBe('creating')
})
it('thrown ApiError from create propagates and does not become saved success',async()=>{
 create.mockRejectedValueOnce(new ApiError(422,'CDEK_REJECTED','fixture rejection',{messages:['fixture']}));expect((await submit()).statusCode).toBe(422);expect(row.cdekState).toBe('creating');expect(row.cdekUuid).toBeNull()
})
it('secondary real admin-service read failure cannot return stale success',async()=>{
 Object.assign(row,{cdekState:'accepted',cdekUuid:uuid});boundary.find.mockImplementation(async({include}:any)=>{if(include)throw new Error('fixture DTO read failure');return {...row}})
 const r=await submit();expect(r.statusCode).toBe(500);expect(r.json().cdek).toBeUndefined();expect(create).not.toHaveBeenCalled()
})
it('repeating INVALID is a new create in current inherited retry policy (observational control)',async()=>{
 poll.mockResolvedValue({...info,requestState:'INVALID',requestErrors:['fixture invalid']});expect((await submit()).statusCode).toBe(422);expect((await submit()).statusCode).toBe(422);expect(create).toHaveBeenCalledTimes(2);expect(row.cdekState).toBe('invalid');expect(row.cdekUuid).toBe(uuid)
})
it('known INVALID with persistence failure must not return success as accepted',async()=>{
 poll.mockResolvedValueOnce({...info,requestState:'INVALID',requestErrors:['fixture invalid']})
 boundary.update.mockImplementation(async({data}:any)=>{if(data.cdekState==='invalid')throw new Error('fixture persistence unavailable');Object.assign(row,data);return {...row}})
 const r=await submit();console.info('INVALID_DB_OBSERVATION',JSON.stringify({status:r.statusCode,state:row.cdekState,uuid:row.cdekUuid,creates:create.mock.calls.length}))
 expect(r.statusCode).not.toBe(200);expect(row.cdekUuid).toBe(uuid);expect(create).toHaveBeenCalledTimes(1)
})
it('expired timeout claim with empty provider lookup allows another create under inherited lease policy',async()=>{
 create.mockRejectedValueOnce(new CdekUnavailableError('fixture timeout'))
 expect((await submit()).statusCode).toBe(503)
 row.cdekRequestedAt=new Date(now-6*60_000);lookup.mockResolvedValueOnce(null)
 expect((await submit()).statusCode).toBe(200);expect(lookup).toHaveBeenCalledTimes(1);expect(create).toHaveBeenCalledTimes(2)
})
it.each(['accepted','created'])('saved unpaid %s replay requires explicit super_admin force',async(cdekState)=>{
 Object.assign(row,{paymentStatus:'pending',cdekState,cdekUuid:uuid});role='super_admin'
 expect((await submit()).statusCode).toBe(409)
 expect((await submit(true)).statusCode).toBe(200)
 role='orders_manager';expect((await submit(true)).statusCode).toBe(403)
 expect(create).not.toHaveBeenCalled();expect(row.cdekUuid).toBe(uuid)
})
it('provider polling transport failure remains unknown accepted outcome with same UUID replay',async()=>{
 poll.mockRejectedValueOnce(new CdekUnavailableError('timeout'))
 expect((await submit()).statusCode).toBe(200);expect((await submit()).statusCode).toBe(200)
 expect(row.cdekState).toBe('accepted');expect(row.cdekUuid).toBe(uuid);expect(create).toHaveBeenCalledTimes(1)
})
it('non-INVALID result application failure propagates with UUID and original cause',async()=>{
 const cause=new Error('fixture apply read failure')
 boundary.find.mockImplementation(async({select}:any)=>{if(select===undefined || select.cdekStatusCode)throw cause;return {...row}})
 const sync=(await import('../../src/services/cdek/registry')).getCdekSync()!
 await expect(sync.submit(id,'manager')).rejects.toBe(cause)
 expect(row.cdekUuid).toBe(uuid);expect(create).toHaveBeenCalledTimes(1)
})
it('known INVALID persistence failure preserves provider messages and secondary cause inventory without duplicate create',async()=>{
 const cause=new Error('fixture invalid write failure')
 poll.mockResolvedValueOnce({...info,requestState:'INVALID',requestErrors:['fixture first provider cause']})
 boundary.update.mockImplementation(async({data}:any)=>{if(data.cdekState==='invalid')throw cause;Object.assign(row,data);return {...row}})
 const r=await submit();expect(r.statusCode).toBe(422)
 expect(r.json().error).toMatchObject({code:'CDEK_REJECTED',details:{messages:['fixture first provider cause']}})
 expect(log.warn).toHaveBeenCalledWith(expect.objectContaining({orderId:id,reason:'Error'}),expect.any(String))
 expect(row.cdekUuid).toBe(uuid);expect(create).toHaveBeenCalledTimes(1)
 expect((await submit()).statusCode).toBe(200);expect(create).toHaveBeenCalledTimes(1)
 // The saved state remains accepted when the INVALID write fails: no claim of durable INVALID recovery.
})

it('known INVALID rejection retains application cause without exposing it through the API',async()=>{
 const cause=new Error('fixture private application cause')
 poll.mockResolvedValueOnce({...info,requestState:'INVALID',requestErrors:['fixture first provider cause']})
 boundary.update.mockImplementation(async({data}:any)=>{if(data.cdekState==='invalid')throw cause;Object.assign(row,data);return {...row}})
 const sync=(await import('../../src/services/cdek/registry')).getCdekSync()!
 await expect(sync.submit(id,'manager')).rejects.toMatchObject({status:422,code:'CDEK_REJECTED',details:{messages:['fixture first provider cause']},cause})
 expect(row.cdekUuid).toBe(uuid);expect(create).toHaveBeenCalledTimes(1)
})
