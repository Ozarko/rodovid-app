import { createClient } from 'npm:@supabase/supabase-js@2.121.0'
import { makeHandler } from './handler.js'
const url = Deno.env.get('SUPABASE_URL')
const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
if (!url || !key) throw new Error('Supabase server environment unavailable')
const client = createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}})
Deno.serve(makeHandler(client))
