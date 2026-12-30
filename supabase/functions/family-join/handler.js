const ORIGINS = new Set(['https://ozarko.github.io','http://localhost:3000'])
const REDIRECT = 'https://ozarko.github.io/rodovid-app/'
const TOKEN = /^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
function respond(origin,status,body) {
  const headers = {'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin',
    'Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'}
  if(ORIGINS.has(origin)) headers['Access-Control-Allow-Origin']=origin
  return new Response(body===null?null:JSON.stringify(body),{status,headers})
}
const accepted = origin => respond(origin,200,{accepted:true})
async function failReservation(client,id) {
  try { await client.rpc('fail_family_link',{p_reservation_id:id}) } catch { /* leave reserved */ }
}
export function makeHandler(client) {
  return async req => {
    const origin=req.headers.get('Origin')
    if(origin && !ORIGINS.has(origin)) return respond(origin,403,{error:'origin_not_allowed'})
    if(req.method==='OPTIONS') return respond(origin,204,null)
    if(req.method!=='POST') return respond(origin,405,{error:'method_not_allowed'})
    let reservationId
    try {
      if(Number(req.headers.get('Content-Length')??0)>4096) return respond(origin,413,{error:'request_too_large'})
      const body=await req.text()
      if(body.length>4096) return respond(origin,413,{error:'request_too_large'})
      let input
      try { input=JSON.parse(body) } catch { return respond(origin,400,{error:'invalid_request'}) }
      if(!input || typeof input!=='object' || Array.isArray(input)
        || Object.keys(input).some(k=>k!=='email'&&k!=='token')
        || typeof input.token!=='string'|| typeof input.email!=='string') return respond(origin,400,{error:'invalid_request'})
      const email=input.email.trim().toLowerCase()
      if(email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return respond(origin,400,{error:'invalid_request'})
      if(!TOKEN.test(input.token)) return accepted(origin)
      const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(input.token))
      const hash=Array.from(new Uint8Array(bytes), b=>b.toString(16).padStart(2,'0')).join('')
      const reserved=await client.rpc('reserve_family_link',{p_token_hash:hash,p_email:email})
      if(reserved.error || !Array.isArray(reserved.data) || reserved.data.length!==1) return accepted(origin)
      reservationId=reserved.data[0].reservation_id
      if(typeof reservationId!=='string'||!UUID.test(reservationId)) return accepted(origin)
      if(reserved.data[0].role!=='viewer') {await failReservation(client,reservationId);return accepted(origin)}
      const invited=await client.auth.admin.inviteUserByEmail(email,{redirectTo:REDIRECT})
      const user=invited.data?.user
      if(invited.error || !user?.id || !UUID.test(user.id) || user.email?.toLowerCase()!==email) {
        await failReservation(client,reservationId); return accepted(origin)
      }
      const finalized=await client.rpc('finalize_family_link',{p_reservation_id:reservationId,p_auth_user_id:user.id})
      if(finalized.error||typeof finalized.data!=='string'||!UUID.test(finalized.data)) await failReservation(client,reservationId)
      return accepted(origin)
    } catch {
      if(reservationId) await failReservation(client,reservationId)
      return accepted(origin)
    }
  }
}
