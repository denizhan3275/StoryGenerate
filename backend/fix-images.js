#!/usr/bin/env node

import { createClient } from '@supabase/supabase-js'
import dotenv from 'dotenv'
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

// Get the directory of the current file
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Load environment variables from the backend directory
dotenv.config({ path: join(__dirname, '.env') });

// Supabase configuration
const supabaseUrl = process.env.SUPABASE_URL
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

console.log('Supabase URL:', supabaseUrl);
console.log('Service Key present:', !!supabaseServiceKey);

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('❌ Missing Supabase configuration')
  console.error('Required: SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY')
  process.exit(1)
}

const supabase = createClient(supabaseUrl, supabaseServiceKey)

// Function to fix malformed image URLs in the database
async function fixMalformedImageUrls() {
  try {
    console.log('🔧 Checking for malformed image URLs...')
    
    // Get all story images with all required fields
    const { data: images, error } = await supabase
      .from('story_images')
      .select('id, image_url, story_id, alt_text, order_index, created_at')
    
    if (error) {
      console.error('❌ Error fetching images:', error)
      return
    }
    
    if (!images || images.length === 0) {
      console.log('✅ No images found to fix')
      return
    }
    
    let fixedCount = 0
    const updates = []
    
    console.log(`🔍 Found ${images.length} images to check`)
    
    // Process each image
    for (const image of images) {
      let fixedUrl = image.image_url
      
      // Check if URL needs fixing - only fix duplicate story-images, not file extensions
      if (fixedUrl && fixedUrl.includes('story-images/story-images/')) {
        
        console.log('Found malformed URL:', fixedUrl)
        
        // Fix duplicate story-images in path
        fixedUrl = fixedUrl.replace(/story-images\/story-images\//g, 'story-images/')
        
        // Only update if URL was actually changed
        if (fixedUrl !== image.image_url) {
          console.log('Fixed URL:', image.image_url, '->', fixedUrl)
          // Make sure we include all required fields
          updates.push({
            id: image.id,
            image_url: fixedUrl,
            story_id: image.story_id,
            alt_text: image.alt_text,
            order_index: image.order_index,
            created_at: image.created_at
          })
          fixedCount++
        }
      }
    }
    
    // Apply updates if needed
    if (updates.length > 0) {
      console.log(`🔧 Fixing ${updates.length} malformed image URLs...`)
      
      const { error: updateError } = await supabase
        .from('story_images')
        .upsert(updates, { onConflict: 'id' })
      
      if (updateError) {
        console.error('❌ Error updating image URLs:', updateError)
      } else {
        console.log(`✅ Successfully fixed ${fixedCount} image URLs`)
      }
    } else {
      console.log('✅ No malformed image URLs found')
    }
    
  } catch (error) {
    console.error('❌ Error fixing image URLs:', error)
  }
}

// Run the fix
console.log('🚀 Starting image URL fix...')
fixMalformedImageUrls()
  .then(() => {
    console.log('🎉 Image URL fix completed!')
    process.exit(0)
  })
  .catch((error) => {
    console.error('💥 Fix failed:', error)
    process.exit(1)
  })