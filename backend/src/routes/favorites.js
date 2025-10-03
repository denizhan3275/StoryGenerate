import express from 'express'
import { supabase } from '../lib/supabaseClient.js'
import { v4 as uuidv4 } from 'uuid'

const router = express.Router()

// Add story to favorites
router.post('/', async (req, res) => {
  try {
    const { story_id } = req.body
    const userId = req.user.id

    if (!story_id) {
      return res.status(400).json({ error: 'Story ID is required' })
    }

    // Check if story exists and belongs to user
    const { data: story, error: storyError } = await supabase
      .from('stories')
      .select('id')
      .eq('id', story_id)
      .eq('user_id', userId)
      .single()

    if (storyError || !story) {
      return res.status(404).json({ error: 'Story not found' })
    }

    // Check if already in favorites
    const { data: existingFavorite } = await supabase
      .from('favorites')
      .select('id')
      .eq('story_id', story_id)
      .eq('user_id', userId)
      .single()

    if (existingFavorite) {
      return res.status(400).json({ error: 'Story already in favorites' })
    }

    // Add to favorites
    const { data: favorite, error } = await supabase
      .from('favorites')
      .insert([
        {
          id: uuidv4(),
          user_id: userId,
          story_id: story_id
        }
      ])
      .select()
      .single()

    if (error) {
      throw error
    }

    res.status(201).json(favorite)
  } catch (error) {
    console.error('Add favorite error:', error)
    res.status(500).json({ error: 'Failed to add favorite' })
  }
})

// Remove from favorites
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params
    const userId = req.user.id

    const { error } = await supabase
      .from('favorites')
      .delete()
      .eq('id', id)
      .eq('user_id', userId)

    if (error) {
      return res.status(404).json({ error: 'Favorite not found' })
    }

    res.json({ message: 'Removed from favorites' })
  } catch (error) {
    console.error('Remove favorite error:', error)
    res.status(500).json({ error: 'Failed to remove favorite' })
  }
})

// Get user's favorites
router.get('/', async (req, res) => {
  try {
    const userId = req.user.id

    const { data: favorites, error } = await supabase
      .from('favorites')
      .select(`
        *,
        stories (
          id,
          title,
          content,
          created_at,
          has_images,
          status
        )
      `)
      .eq('user_id', userId)
      .order('created_at', { ascending: false })

    if (error) {
      throw error
    }

    res.json(favorites)
  } catch (error) {
    console.error('Get favorites error:', error)
    res.status(500).json({ error: 'Failed to fetch favorites' })
  }
})

export default router