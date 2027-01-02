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
    const q={data:[],select(){return q},eq(){return q},is(){return q},maybeSingle:async()=>{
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
/** Every table answers with what the story needs, and every call is written down. */
function post({code,reserved=[{reservation_id:'r'}],spent=[]}={}){
  const calls=[],roles=[],guest='00000000-0000-4000-8000-000000000002',link='00000000-0000-4000-8000-000000000003'
  let admin=true
  const client={
    auth:{
      getUser:async()=>({data:{user:{id:adminId}}}),
      admin:{inviteUserByEmail:async(email,options)=>{
        calls.push(['letter',email,options.data])
        return code?{error:{code}}:{data:{user:{id:guest,email}}}
      }},
    },
    rpc:async(name,args)=>{
      calls.push([name,args])
      if(name==='reserve_family_link')return reserved?{data:reserved}:{error:{message:'private detail'}}
      return {data:name==='finalize_family_link'?link:true}
    },
    from(table){
      const q={column:'',
        select(columns){q.columns=columns;return q},eq(column){q.column=column;return q},insert(row){if(row.role)roles.push(row.role);return q},
        is(){return table==='family_invitation_links'?Promise.resolve({data:spent}):q},
        single:async()=>({data:{id:link,person_id:'synthetic'}}),
        maybeSingle:async()=>{
          if(table==='people')return {data:{id:'synthetic',display_name:'Вигадана Людина'}}
          if(table==='family_memberships'&&q.column==='user_id'){const data=admin?{role:'admin'}:{person_id:'synthetic'};admin=false;return {data}}
          return {data:null}
        }}
      return q
    },
  }
  return {run:makeHandler(client),calls,roles,link,names:()=>calls.map(([name])=>name)}
}
const letter={action:'send_invite',person_id:'synthetic',email:' Guest@Example.com '}
test('a letter goes to the relative, and the link itself is never shown to the admin',async()=>{
  const p=post(),r=await p.run(req(letter))
  assert.equal(r.status,200)
  const told=await r.json()
  assert.deepEqual(Object.keys(told),['invitation'])
  assert.equal(told.invitation.reserved_email,'guest@example.com')
  assert.deepEqual(p.calls.find(([name])=>name==='letter'),['letter','guest@example.com',{person:'Вигадана Людина',from:'Вигадана Людина'}])
  assert.deepEqual(p.names(),['reserve_family_link','letter','finalize_family_link'])
})
test('a letter that did not go leaves nothing behind and says why',async()=>{
  for(const [code,status,error] of [['email_address_not_authorized',503,'mail_not_ready'],['over_email_send_rate_limit',429,'mail_limit'],['odd',502,'letter_not_sent']]){
    const p=post({code}),r=await p.run(req(letter))
    assert.equal(r.status,status)
    assert.deepEqual(await r.json(),{error})
    assert.deepEqual(p.names(),['reserve_family_link','letter','revoke_family_link'])
  }
})
test('a wrong or taken address gets no letter',async()=>{
  const wrong=post()
  assert.equal((await wrong.run(req({...letter,email:'not an address'}))).status,400)
  assert.deepEqual(wrong.names(),[])
  const taken=post({reserved:null})
  assert.equal((await taken.run(req(letter))).status,409)
  assert.equal(taken.names().includes('letter'),false)
})
test('only what ran out or failed makes room for a new letter',async()=>{
  const spent=[{id:'old',expires_at:'2020-01-01',failed_at:null},{id:'failed',expires_at:'2999-01-01',failed_at:'2020-01-01'},{id:'works',expires_at:'2999-01-01',failed_at:null}]
  const p=post({spent})
  await p.run(req(letter))
  const back=p.calls.filter(([name])=>name==='revoke_family_link').map(([,args])=>args.p_link_id)
  assert.deepEqual([...new Set(back)],['old','failed'])
})
test('a letter may invite an administrator, a reader by default, and nobody else',async()=>{
  const admin=post()
  assert.equal((await admin.run(req({...letter,role:'admin'}))).status,200)
  assert.deepEqual(admin.roles,['admin'])
  const reader=post()
  await reader.run(req(letter))
  assert.deepEqual(reader.roles,['viewer'])
  for(const role of ['editor','owner','',['admin']]){
    const odd=post()
    assert.equal((await odd.run(req({...letter,role}))).status,400)
    assert.deepEqual([odd.roles,odd.names()],[[],[]])
  }
})
test('a reader cannot invite an administrator',async()=>{
  const f=fake('viewer')
  assert.equal((await makeHandler(f.client)(req({...letter,role:'admin'}))).status,403)
  assert.equal(f.calls.length,0)
})
