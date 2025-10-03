import { createClient } from '@supabase/supabase-js'

// Supabase configuration
const supabaseUrl = import.meta.env.VITE_SUPABASE_URL || 'https://csypdnvryennowzbbbyc.supabase.co'
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNzeXBkbnZyeWVubm93emJiYnljIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTkwNDI0OTQsImV4cCI6MjA3NDYxODQ5NH0.PJnb9dc4IWXeKXYD8BvCM6JAuZ5-kUJ2qkzZgjs9wNQ'

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    redirectTo: 'http://localhost:5173',
    autoRefreshToken: true,
    persistSession: true
  }
})