#!/usr/bin/env node

import { createClient } from '@supabase/supabase-js'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import dotenv from 'dotenv'

// Load environment variables
dotenv.config()

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// Supabase configuration
const supabaseUrl = process.env.SUPABASE_URL
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('❌ Missing Supabase configuration')
  console.error('Required: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY')
  process.exit(1)
}

const supabase = createClient(supabaseUrl, supabaseServiceKey)

async function setupDatabase() {
  try {
    console.log('🔧 Setting up database schema...')
    
    // Read the schema file
    const schemaPath = path.join(__dirname, 'database_schema.sql')
    const schema = fs.readFileSync(schemaPath, 'utf8')
    
    // Split schema into individual statements
    const statements = schema
      .split(';')
      .map(stmt => stmt.trim())
      .filter(stmt => stmt.length > 0 && !stmt.startsWith('--'))
    
    console.log(`📝 Found ${statements.length} SQL statements to execute`)
    
    // Execute each statement
    for (let i = 0; i < statements.length; i++) {
      const statement = statements[i] + ';'
      
      try {
        console.log(`⚡ Executing statement ${i + 1}/${statements.length}...`)
        const { error } = await supabase.rpc('exec_sql', { sql: statement })
        
        if (error && !error.message.includes('already exists')) {
          console.warn(`⚠️  Warning in statement ${i + 1}:`, error.message)
        }
      } catch (err) {
        console.warn(`⚠️  Error in statement ${i + 1}:`, err.message)
      }
    }
    
    console.log('✅ Database schema setup completed!')
    
    // Test the setup by checking if tables exist
    console.log('🔍 Verifying tables...')
    const { data: tables, error: tablesError } = await supabase
      .from('information_schema.tables')
      .select('table_name')
      .eq('table_schema', 'public')
    
    if (!tablesError && tables) {
      const tableNames = tables.map(t => t.table_name)
      const expectedTables = ['profiles', 'stories', 'story_images', 'favorites', 'tests', 'test_results']
      
      for (const table of expectedTables) {
        if (tableNames.includes(table)) {
          console.log(`✓ Table '${table}' exists`)
        } else {
          console.log(`✗ Table '${table}' missing`)
        }
      }
    }
    
  } catch (error) {
    console.error('❌ Database setup failed:', error)
    process.exit(1)
  }
}

// Alternative setup using raw SQL execution
async function setupDatabaseRaw() {
  try {
    console.log('🔧 Setting up database schema (raw SQL)...')
    
    // Create profiles table
    await executeSQL(`
      CREATE TABLE IF NOT EXISTS profiles (
        id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
        username TEXT UNIQUE NOT NULL,
        full_name TEXT,
        avatar_url TEXT,
        bio TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      )
    `)
    
    // Create stories table
    await executeSQL(`
      CREATE TABLE IF NOT EXISTS stories (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
        title TEXT NOT NULL,
        content TEXT NOT NULL,
        original_prompt TEXT,
        words_to_learn TEXT[] DEFAULT '{}',
        characters TEXT[] DEFAULT '{}',
        length_choice TEXT DEFAULT 'medium',
        has_images BOOLEAN DEFAULT FALSE,
        status TEXT DEFAULT 'completed' CHECK (status IN ('generating', 'pending_images', 'completed', 'failed')),
        created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
      )
    `)
    
    // Enable RLS
    await executeSQL('ALTER TABLE profiles ENABLE ROW LEVEL SECURITY')
    await executeSQL('ALTER TABLE stories ENABLE ROW LEVEL SECURITY')
    
    // Create RLS policies
    await executeSQL(`
      CREATE POLICY IF NOT EXISTS "Users can view all profiles" ON profiles FOR SELECT USING (true)
    `)
    
    await executeSQL(`
      CREATE POLICY IF NOT EXISTS "Users can update own profile" ON profiles FOR UPDATE USING (auth.uid() = id)
    `)
    
    await executeSQL(`
      CREATE POLICY IF NOT EXISTS "Users can insert own profile" ON profiles FOR INSERT WITH CHECK (auth.uid() = id)
    `)
    
    await executeSQL(`
      CREATE POLICY IF NOT EXISTS "Users can view own stories" ON stories FOR SELECT USING (auth.uid() = user_id)
    `)
    
    await executeSQL(`
      CREATE POLICY IF NOT EXISTS "Users can insert own stories" ON stories FOR INSERT WITH CHECK (auth.uid() = user_id)
    `)
    
    await executeSQL(`
      CREATE POLICY IF NOT EXISTS "Users can update own stories" ON stories FOR UPDATE USING (auth.uid() = user_id)
    `)
    
    await executeSQL(`
      CREATE POLICY IF NOT EXISTS "Users can delete own stories" ON stories FOR DELETE USING (auth.uid() = user_id)
    `)
    
    // Create the trigger function
    await executeSQL(`
      CREATE OR REPLACE FUNCTION public.handle_new_user()
      RETURNS TRIGGER AS $$
      BEGIN
        INSERT INTO public.profiles (id, username, full_name, avatar_url)
        VALUES (
          NEW.id,
          COALESCE(NEW.raw_user_meta_data->>'username', split_part(NEW.email, '@', 1)),
          COALESCE(NEW.raw_user_meta_data->>'full_name', ''),
          COALESCE(NEW.raw_user_meta_data->>'avatar_url', '')
        );
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql SECURITY DEFINER
    `)
    
    // Create the trigger
    await executeSQL(`
      CREATE OR REPLACE TRIGGER on_auth_user_created
        AFTER INSERT ON auth.users
        FOR EACH ROW EXECUTE FUNCTION public.handle_new_user()
    `)
    
    console.log('✅ Database schema setup completed!')
    
  } catch (error) {
    console.error('❌ Database setup failed:', error)
  }
}

async function executeSQL(sql) {
  try {
    console.log('Executing:', sql.substring(0, 100) + '...')
    const { error } = await supabase.rpc('exec_sql', { sql })
    
    if (error && !error.message.includes('already exists')) {
      console.warn('SQL Warning:', error.message)
    }
  } catch (err) {
    console.warn('SQL Error:', err.message)
  }
}

// Run the setup
console.log('🚀 Starting database setup...')
setupDatabaseRaw()
  .then(() => {
    console.log('🎉 Setup completed!')
    process.exit(0)
  })
  .catch((error) => {
    console.error('💥 Setup failed:', error)
    process.exit(1)
  })