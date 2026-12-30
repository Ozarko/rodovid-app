import test from 'node:test'
import assert from 'node:assert/strict'
import { makeHandler } from './handler.js'
const reservation='00000000-0000-4000-8000-000000000001'
const uid='00000000-0000-4000-8000-000000000002'
const token='A'.repeat(43)
const email='relative@example.com'
function req(input={token,email},origin='https://ozarko.github.io'){
  return new Request('https://example.supabase.co',{method:'POST',headers:{Origin:origin},body:JSON.stringify(input)})
}
function fake({providerError=false,finalizeError=false}={}){
  const calls=[]
  let reserved=false
  const client={rpc:async(name,args)=>{
    calls.push([name,args])
    if(name==='reserve_family_link'){
      if(reserved) return {error:'used'}
      reserved=true;return {data:[{reservation_id:reservation,role:'viewer'}]}
    }
    if(name==='finalize_family_link')return finalizeError?{error:'private failure'}:{data:reservation}
    return {data:true}
  },auth:{admin:{inviteUserByEmail:async(email,opts)=>{
    calls.push(['invite',email,opts])
    return providerError?{error:'private failure'}:{data:{user:{id:uid,email}}}
  }}}}
  return {client,calls}
}
test('reservation before provider; hash only, normalized email and fixed redirect; no replay',async()=>{
  const f=fake(),handler=makeHandler(f.client)
  const response=await handler(req({token,email:email.toUpperCase()}))
  assert.deepEqual(await response.json(),{accepted:true})
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))
  assert.deepEqual(f.calls,[['reserve_family_link',{p_token_hash:Buffer.from(bytes).toString('hex'),p_email:email}],
    ['invite',email,{redirectTo:'https://ozarko.github.io/rodovid-app/'}],
    ['finalize_family_link',{p_reservation_id:reservation,p_auth_user_id:uid}]])
  assert.deepEqual(await (await handler(req())).json(),{accepted:true})
  assert.equal(f.calls.filter(x=>x[0]==='invite').length,1)
})
test('bad origin/token/password cannot trigger native email',async()=>{
  const f=fake(),handler=makeHandler(f.client)
  assert.equal((await handler(req({token,email},'https://evil.example'))).status,403)
  assert.equal((await handler(req({token,email,password:'not-accepted'}))).status,400)
  assert.deepEqual(await (await handler(req({token:'short',email}))).json(),{accepted:true})
  assert.equal(f.calls.length,0)
})
test('provider and finalization failure burn reservation and return no details',async()=>{
  for(const options of [{providerError:true},{finalizeError:true}]){
    const f=fake(options),handler=makeHandler(f.client)
    assert.deepEqual(await (await handler(req())).json(),{accepted:true})
    assert.deepEqual(f.calls.at(-1),['fail_family_link',{p_reservation_id:reservation}])
  }
})
