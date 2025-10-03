import express from 'express'
import { supabase } from '../lib/supabaseClient.js'
import { v4 as uuidv4 } from 'uuid'

const router = express.Router()

// n8n webhook to receive generated images
router.post('/n8n', async (req, res) => {
  try {
    const { story_id, success, images, webhook_secret } = req.body

    // Verify webhook secret
    if (webhook_secret !== process.env.N8N_WEBHOOK_SECRET) {
      return res.status(401).json({ error: 'Invalid webhook secret' })
    }

    // Handle your response format: { success: true, images: [...] }
    if (!story_id || !success || !images || !Array.isArray(images)) {
      return res.status(400).json({ error: 'Invalid webhook payload' })
    }

    // Verify story exists
    const { data: story, error: storyError } = await supabase
      .from('stories')
      .select('id, status, title')
      .eq('id', story_id)
      .single()

    if (storyError || !story) {
      return res.status(404).json({ error: 'Story not found' })
    }

    // Process and save images (n8n already split into 3 sections)
    const imageRecords = []
    for (let i = 0; i < images.length; i++) {
      let imageUrl = images[i] // Direct URL from your Supabase Storage
      
      // Validate that we have a proper image URL
      if (!imageUrl || typeof imageUrl !== 'string') {
        console.warn(`Invalid image URL for story ${story_id}, section ${i}:`, imageUrl);
        continue;
      }
      
      // Fix malformed URLs by removing duplicate story-images (but keep file extensions as they are)
      // Remove duplicate "story-images/" segments
      imageUrl = imageUrl.replace(/story-images\/story-images\//g, 'story-images/');
      
      // Additional validation to ensure URL is properly formatted
      try {
        new URL(imageUrl); // This will throw if the URL is malformed
      } catch (urlError) {
        console.error(`Malformed URL for story ${story_id}, section ${i}:`, imageUrl);
        continue;
      }
      
      // Create descriptive alt text based on section
      const sectionNames = ['Beginning', 'Middle', 'End']
      const altText = `${story.title} - ${sectionNames[i] || `Section ${i + 1}`}`
      
      // Save image metadata to database
      const imageRecord = {
        id: uuidv4(),
        story_id: story_id,
        image_url: imageUrl, // Direct Supabase Storage URL
        alt_text: altText,
        order_index: i // 0=Beginning, 1=Middle, 2=End (from n8n)
      }
      
      imageRecords.push(imageRecord)
    }

    // Insert image records
    const { error: imageError } = await supabase
      .from('story_images')
      .insert(imageRecords)

    if (imageError) {
      throw imageError
    }

    // Update story to mark that it has images and is completed
    const { error: updateError } = await supabase
      .from('stories')
      .update({ 
        has_images: true,
        status: 'completed',
        updated_at: new Date().toISOString()
      })
      .eq('id', story_id)

    if (updateError) {
      throw updateError
    }

    res.json({ 
      message: 'Images processed successfully',
      images_count: imageRecords.length,
      story_id: story_id
    })

  } catch (error) {
    console.error('Webhook processing error:', error)
    res.status(500).json({ error: 'Failed to process webhook' })
  }
})

export default router