const ORIGINS = new Set(['https://ozarko.github.io', 'http://localhost:3000'])
const REDIRECT = 'https://ozarko.github.io/rodovid-app/'
const LINK_COLUMNS = 'id,person_id,role,created_by,created_at,expires_at,reserved_at,reserved_email,finalized_at,native_invitation_id,revoked_at,failed_at'
const MEMBER_COLUMNS = 'user_id,role,person_id,created_at'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

class Failure extends Error {
  constructor(status, code) { super(code); this.status = status; this.code = code }
}
const fail = (status, code) => { throw new Failure(status, code) }
const isUuid = (value) => typeof value === 'string' && UUID.test(value)
const isPersonId = (value) => typeof value === 'string' && value.length > 0 && value.length <= 200 && value.trim() === value
function headers(origin) {
  const result = {
    'Content-Type': 'application/json', 'Cache-Control': 'no-store',
    'Vary': 'Origin',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  }
  if (origin && ORIGINS.has(origin)) result['Access-Control-Allow-Origin'] = origin
  return result
}
function respond(origin, status, body) {
  return new Response(body === null ? null : JSON.stringify(body), { status, headers: headers(origin) })
}

async function requireAdmin(client, req) {
  const match = /^Bearer\s+(\S+)$/i.exec(req.headers.get('Authorization') ?? '')
  if (!match) fail(401, 'authentication_required')
  const { data, error } = await client.auth.getUser(match[1])
  if (error || !data?.user?.id || data.user.is_anonymous) fail(401, 'authentication_required')
  const result = await client.from('family_memberships').select('role').eq('user_id', data.user.id).maybeSingle()
  if (result.error) fail(503, 'authorization_unavailable')
  if (result.data?.role !== 'admin') fail(403, 'admin_required')
  return data.user.id
}

async function requirePerson(client, id) {
  if (!isPersonId(id)) fail(400, 'invalid_person_id')
  const result = await client.from('people').select('id').eq('id', id).maybeSingle()
  if (result.error) fail(503, 'person_lookup_failed')
  if (!result.data) fail(404, 'person_not_found')
}
async function assertAvailablePerson(client, personId) {
  const member = await client.from('family_memberships').select('user_id').eq('person_id', personId).maybeSingle()
  if (member.error) fail(503, 'membership_lookup_failed')
  if (member.data) fail(409, 'person_already_bound')
  const pending = await client.from('family_invitations').select('id').eq('person_id', personId).is('claimed_at', null).is('revoked_at', null).maybeSingle()
  if (pending.error) fail(503, 'invitation_lookup_failed')
  if (pending.data) fail(409, 'person_has_outstanding_invitation')
}
/** What ran out or failed makes room for a new invitation. One that still works has to be taken back by hand. */
async function clearSpent(client, column, value) {
  const old = await client.from('family_invitation_links').select('id,expires_at,failed_at').eq(column,value).is('revoked_at',null)
  if (old.error || !old.data) fail(503,'invitation_lookup_failed')
  const spent = old.data.filter(row=>row.failed_at || Date.parse(row.expires_at)<=Date.now())
  for (const {id} of spent) {
    // A claimed invitation stays: the function itself refuses to take it back.
    const revoked = await client.rpc('revoke_family_link',{p_link_id:id})
    if (revoked.error) fail(503,'revocation_failed')
  }
}
/** Who may come in this way. Nobody is a reader and an administrator by mistake, so any other word is refused. */
function roleFrom(input, allowed) {
  const role = input.role ?? 'viewer'
  if (!allowed.includes(role)) fail(400,'invalid_role')
  return role
}
async function prepareLink(client, actor, input, role) {
  const personId = input.person_id
  await requirePerson(client, personId)
  await clearSpent(client,'person_id',personId)
  await assertAvailablePerson(client, personId)
  const random = crypto.getRandomValues(new Uint8Array(32))
  const token = btoa(String.fromCharCode(...random)).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(token))
  const hash = Array.from(new Uint8Array(digest), b=>b.toString(16).padStart(2,'0')).join('')
  const saved = await client.from('family_invitation_links').insert({token_hash:hash,person_id:personId,role,created_by:actor})
    .select(LINK_COLUMNS).single()
  if (saved.error || !saved.data) fail(409,'invitation_not_saved')
  return {saved:saved.data,token,hash}
}
/** Whoever holds a link may use it, so it never makes an administrator. */
async function createLink(client, actor, input) {
  const {saved,token} = await prepareLink(client,actor,input,roleFrom(input,['viewer']))
  return {invitation:{...saved,claimed_at:null},action_link:REDIRECT+'#join='+token}
}
/** The names in the letter. Without them it is still a letter, only less warm. */
async function namesFor(client, actor, personId) {
  const member = await client.from('family_memberships').select('person_id').eq('user_id',actor).maybeSingle()
  const nameOf = async (id) => id ? (await client.from('people').select('display_name').eq('id',id).maybeSingle()).data?.display_name ?? '' : ''
  const [person,from] = await Promise.all([nameOf(personId),nameOf(member.data?.person_id)])
  return {person,from}
}
const refusals = {email_address_not_authorized:[503,'mail_not_ready'],over_email_send_rate_limit:[429,'mail_limit']}
/** The letter goes straight to the relative. If it cannot, nothing is left behind that would block the next attempt. */
async function sendInvite(client, actor, input) {
  const role = roleFrom(input,['viewer','admin'])
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : ''
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400,'invalid_email')
  await clearSpent(client,'reserved_email',email)
  const {saved,hash} = await prepareLink(client,actor,input,role)
  const giveUp = async (status,code) => {
    await client.rpc('revoke_family_link',{p_link_id:saved.id})
    fail(status,code)
  }
  const reserved = await client.rpc('reserve_family_link',{p_token_hash:hash,p_email:email})
  if (reserved.error || reserved.data?.length !== 1) await giveUp(409,'email_unavailable')
  const data = await namesFor(client,actor,input.person_id)
  const invited = await client.auth.admin.inviteUserByEmail(email,{redirectTo:REDIRECT,data})
  const user = invited.data?.user
  if (invited.error || !isUuid(user?.id) || user.email?.toLowerCase() !== email)
    await giveUp(...(refusals[invited.error?.code] ?? [502,'letter_not_sent']))
  const finalized = await client.rpc('finalize_family_link',{p_reservation_id:saved.id,p_auth_user_id:user.id})
  if (finalized.error || !isUuid(finalized.data)) await giveUp(503,'invitation_not_saved')
  const now = new Date().toISOString()
  return {invitation:{...saved,reserved_email:email,reserved_at:now,finalized_at:now,claimed_at:null}}
}
async function withClaims(client, rows) {
  const ids = rows.map(row=>row.native_invitation_id).filter(Boolean)
  let claims = new Map()
  if(ids.length) {
    const native = await client.from('family_invitations').select('id,claimed_at').in('id',ids)
    if(native.error || !native.data) fail(503,'invitation_lookup_failed')
    claims = new Map(native.data.map(row=>[row.id,row.claimed_at]))
  }
  return rows.map(row=>({...row,claimed_at:claims.get(row.native_invitation_id) ?? null}))
}
async function listInvites(client) {
  const result = await client.from('family_invitation_links').select(LINK_COLUMNS).order('created_at',{ascending:false}).limit(200)
  if(result.error || !result.data) fail(503,'invitation_lookup_failed')
  return {invitations:await withClaims(client,result.data)}
}
async function revokeInvite(client,input) {
  if(!isUuid(input.invitation_id)) fail(400,'invalid_invitation_id')
  const revoked=await client.rpc('revoke_family_link',{p_link_id:input.invitation_id})
  if(revoked.error) fail(503,'revocation_failed')
  if(revoked.data!==true) fail(409,'invitation_not_revocable')
  const result=await client.from('family_invitation_links').select(LINK_COLUMNS).eq('id',input.invitation_id).single()
  if(result.error || !result.data) fail(503,'invitation_lookup_failed')
  return {invitation:(await withClaims(client,[result.data]))[0]}
}
async function listMembers(client) {
  const result = await client.from('family_memberships').select(MEMBER_COLUMNS).order('created_at', {ascending:true}).limit(1000)
  if (result.error || !result.data) fail(503,'membership_lookup_failed')
  return {members:result.data}
}
async function bindPerson(client, input) {
  if (!isUuid(input.user_id) || (input.person_id !== null && !isPersonId(input.person_id))) fail(400,'invalid_member_binding')
  if (input.person_id !== null) await requirePerson(client,input.person_id)
  // Changing the associated person never changes the member's role.
  const result = await client.from('family_memberships').update({person_id:input.person_id})
    .eq('user_id',input.user_id).select(MEMBER_COLUMNS).maybeSingle()
  if (result.error) fail(409,'member_binding_failed')
  if (!result.data) fail(404,'member_not_found')
  return {membership:result.data}
}

export function makeHandler(client) {
  return async (req) => {
    const origin = req.headers.get('Origin')
    if (origin && !ORIGINS.has(origin)) return respond(origin,403,{error:'origin_not_allowed'})
    if (req.method === 'OPTIONS') return respond(origin,204,null)
    if (req.method !== 'POST') return respond(origin,405,{error:'method_not_allowed'})
    try {
      const actor = await requireAdmin(client,req)
      if (Number(req.headers.get('Content-Length') ?? 0) > 8192) fail(413,'request_too_large')
      const body = await req.text()
      if (body.length > 8192) fail(413,'request_too_large')
      let input
      try { input=JSON.parse(body) } catch { fail(400,'invalid_json') }
      if (!input || typeof input!=='object' || Array.isArray(input)) fail(400,'invalid_json')
      let data
      switch (input.action) {
        case 'create_link': data=await createLink(client,actor,input); break
        case 'send_invite': data=await sendInvite(client,actor,input); break
        case 'list_invites': data=await listInvites(client); break
        case 'revoke_invite': data=await revokeInvite(client,input); break
        case 'list_members': data=await listMembers(client); break
        case 'bind_person': data=await bindPerson(client,input); break
        default: fail(400,'unknown_action')
      }
      return respond(origin,200,data)
    } catch(e) {
      return e instanceof Failure
        ? respond(origin,e.status,{error:e.code})
        : respond(origin,500,{error:'admin_operation_failed'})
    }
  }
}
