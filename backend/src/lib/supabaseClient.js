import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.SUPABASE_URL || 'https://csypdnvryennowzbbbyc.supabase.co'
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNzeXBkbnZyeWVubm93emJiYnljIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc1OTA0MjQ5NCwiZXhwIjoyMDc0NjE4NDk0fQ.rqJ4hKyEYVO-05Uj_rrQe3IgbOr_rGFebm4Y0oIwlco'

if (!supabaseUrl || !supabaseServiceKey || supabaseUrl.includes('placeholder')) {
  console.warn('⚠️  Using real Supabase credentials')
  console.log('Supabase URL:', supabaseUrl)
}

// Admin client with service role key
export const supabase = createClient(
  supabaseUrl, 
  supabaseServiceKey, 
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  }
)

// Regular client for user operations
export const createUserClient = (accessToken) => {
  return createClient(
    supabaseUrl, 
    process.env.SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJ2dXluaXh3bWl0cHdkaHF3YXRyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTkwNjczMTQsImV4cCI6MjA3NDY0MzMxNH0.EtINqWltwiO7dXGQ5bACWALGeLfC60gzfKU27G1g32Y', 
    {
      global: {
        headers: {
          Authorization: `Bearer ${accessToken}`
        }
      }
    }
  )
}