import test from 'node:test'
import assert from 'node:assert/strict'
import { makeHandler } from './handler.js'
const url='https://example.supabase.co'
const origin='https://ozarko.github.io'
const adminId='00000000-0000-4000-8000-000000000001'
function fake(role='admin',failure=false){
  const calls=[]
  let membershipLookups=0
  const client={auth:{getUser:async(token)=>({data:{user:token==='valid'?{id:adminId}:null}})},from(table){
    const q={select(){return q},eq(){return q},is(){return q},maybeSingle:async()=>{
      if(table==='family_memberships'){membershipLookups++;return {data:membershipLookups===1?{role}:null}}
      if(table==='people')return {data:{id:'synthetic'}}
      return {data:null}
    },insert(row){calls.push(row);return q},single:async()=>failure?{error:{message:'private detail'}}:{data:{id:'synthetic-invite'}}}
    return q
  }}
  return {client,calls}
}
function req(input, token='valid', requestOrigin=origin){
  return new Request(url,{method:'POST',headers:{Authorization:'Bearer '+token,Origin:requestOrigin},body:JSON.stringify(input)})
}
const invite={action:'create_link',person_id:'synthetic'}
test('non-admin and unauthorized origin blocked',async()=>{
  const f=fake('viewer'), run=makeHandler(f.client)
  assert.equal((await run(req(invite))).status,403)
  assert.equal((await run(req(invite,'valid','https://other.example'))).status,403)
  assert.equal(f.calls.length,0)
})
test('invalid JWT and admin escalation fail closed',async()=>{
  const f=fake(),run=makeHandler(f.client)
  assert.equal((await run(req(invite,'invalid'))).status,401)
  assert.equal((await run(req({...invite,role:'admin'}))).status,400)
  assert.equal((await makeHandler(fake().client)(req({...invite,action:'create_invite'}))).status,400)
  assert.equal(f.calls.length,0)
})
test('admin generated link contains random token; database receives only SHA-256',async()=>{
  const f=fake(),result=await makeHandler(f.client)(req({...invite,created_by:'forged',expires_at:'2030'}))
  assert.equal(result.status,200)
  const payload=await result.json()
  const token=new URL(payload.action_link).hash.slice(6)
  assert.match(token,/^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/)
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))
  const hash=Buffer.from(bytes).toString('hex')
  assert.deepEqual(f.calls[0],{token_hash:hash,person_id:'synthetic',role:'viewer',created_by:adminId})
  assert.equal(result.headers.get('Cache-Control'),'no-store')
  assert.equal(JSON.stringify(payload.invitation).includes(hash),false)
})
test('insert failure never divulges link or DB error',async()=>{
  const f=fake('admin',true),r=await makeHandler(f.client)(req(invite))
  assert.equal(r.status,409)
  assert.deepEqual(await r.json(),{error:'invitation_not_saved'})
})
