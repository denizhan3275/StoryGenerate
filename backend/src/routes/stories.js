import express from 'express'
import { supabase } from '../lib/supabaseClient.js'
import axios from 'axios'
import { v4 as uuidv4 } from 'uuid'

const router = express.Router()

// Generate story with AI
router.post('/generate', async (req, res) => {
  try {
    const { prompt, words, length_choice, characters, images } = req.body
    const userId = req.user.id

    if (!prompt || prompt.trim() === '') {
      return res.status(400).json({ error: 'Story prompt is required' })
    }

    // Create story record in database with initial values
    const storyId = uuidv4()
    const initialTitle = generateTitle(prompt) // Generate initial title from prompt
    const { data: story, error: storyError } = await supabase
      .from('stories')
      .insert([
        {
          id: storyId,
          user_id: userId,
          title: initialTitle,
          content: prompt, // Start with original prompt as content
          original_prompt: prompt,
          words_to_learn: words || [],
          characters: characters || [],
          length_choice: length_choice || 'medium',
          has_images: images || false,
          status: 'generating'
        }
      ])
      .select()
      .single()

    if (storyError) {
      throw storyError
    }

    // Prepare prompt for AI with better structure
    let aiPrompt = `Sen çocuklar için hikaye yazan deneyimli bir yazarsın.
    
    Hikaye Özellikleri:
    - Ana hikaye: "${prompt}"
    - Hikaye uzunluğu: ${length_choice === 'short' ? '250 kelime' : length_choice === 'medium' ? '500 kelime' : '1000 kelime'}
    - Dil: Türkçe
    - Hedef kitle: 7-14 yaş arası çocuklar
    
    ${words && words.length > 0 ? `- Öğretilecek kelimeler: ${words.join(', ')} (Bu kelimeleri hikaye içinde doğal bir şekilde kullan)` : ''}
    ${characters && characters.length > 0 ? `- Ana karakterler: ${characters.join(', ')}` : ''}
    
    ÖNEMLI YAZIM KURALLARI:
    - Hikayede hiç tırnak işareti (") kullanma
    - Konuşmaları da tırnak işareti olmadan yaz
    - Doğrudan konuşmalar için sadece tire (-) kullan
    - Örnek: Ali dedi ki: Merhaba nasılsın?
    - Örnek: - Bugün hava çok güzel, dedi Ayşe.
    
    Lütfen bu özelliklere uygun, eğitici ve eğlenceli bir hikaye oluştur.
    Hikaye çocukların hayal gücünü geliştirecek ve öğrenme deneyimini destekleyecek şekilde olmalı.
    Tırnak işareti kesinlikle kullanma!`

    // Call Gemini AI API
    let generatedContent = prompt // Start with original prompt as fallback
    let finalTitle = initialTitle
    
    try {
      console.log('Calling Gemini AI with key:', process.env.GEMINI_API_KEY ? 'Present' : 'Missing')
      
      const response = await axios.post(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
        {
          contents: [{
            parts: [{ text: aiPrompt }]
          }],
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 2048,
            topP: 0.8,
            topK: 40
          },
          safetySettings: [
            {
              category: "HARM_CATEGORY_HARASSMENT",
              threshold: "BLOCK_MEDIUM_AND_ABOVE"
            },
            {
              category: "HARM_CATEGORY_HATE_SPEECH",
              threshold: "BLOCK_MEDIUM_AND_ABOVE"
            },
            {
              category: "HARM_CATEGORY_SEXUALLY_EXPLICIT",
              threshold: "BLOCK_MEDIUM_AND_ABOVE"
            },
            {
              category: "HARM_CATEGORY_DANGEROUS_CONTENT",
              threshold: "BLOCK_MEDIUM_AND_ABOVE"
            }
          ]
        },
        {
          headers: {
            'Content-Type': 'application/json'
          },
          timeout: 30000
        }
      )

      if (response.data?.candidates?.[0]?.content?.parts?.[0]?.text) {
        generatedContent = response.data.candidates[0].content.parts[0].text
        finalTitle = generateTitle(generatedContent)
        console.log('AI generation successful')
      } else {
        throw new Error('Invalid AI response structure')
      }
    } catch (aiError) {
      console.error('AI generation error:', aiError.message)
      // Enhanced fallback story
      generatedContent = `Enhanced Story:

${prompt}

This is a wonderful story that teaches us many valuable lessons. The characters ${characters?.join(', ') || 'in our story'} show us the importance of friendship, courage, and learning new things${words && words.length > 0 ? ` like ${words.join(', ')}` : ''}.

The story continues with exciting adventures and important life lessons, making it both entertaining and educational for young readers.`
      finalTitle = generateTitle(generatedContent)
      console.log('Using enhanced fallback story')
    }

    // Update story with generated content
    const { error: updateError } = await supabase
      .from('stories')
      .update({
                content: generatedContent,
        status: images ? 'pending_images' : 'completed',
        updated_at: new Date().toISOString()
      })
      .eq('id', storyId)

    if (updateError) {
      throw updateError
    }

    // If images are requested, send to n8n webhook
    if (images && process.env.N8N_WEBHOOK_URL) {
      try {
        await axios.post(process.env.N8N_WEBHOOK_URL, {
          story_id: storyId,
          story_content: generatedContent,
          characters: characters || [],
          webhook_secret: process.env.N8N_WEBHOOK_SECRET
        })
      } catch (webhookError) {
        console.error('Webhook error:', webhookError)
        // Continue without images
        await supabase
          .from('stories')
          .update({ status: 'completed' })
          .eq('id', storyId)
      }
    }

    res.json({
      id: storyId,
      
      content: generatedContent,
      has_images: images,
      status: images ? 'pending_images' : 'completed'
    })

  } catch (error) {
    console.error('Story generation error:', error)
    res.status(500).json({ error: 'Failed to generate story' })
  }
})

// Get story by ID
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params
    const userId = req.user.id

    const { data: story, error } = await supabase
      .from('stories')
      .select(`
        *,
        story_images (
          id,
          image_url,
          alt_text,
          order_index
        )
      `)
      .eq('id', id)
      .eq('user_id', userId)
      .single()

    if (error) {
      return res.status(404).json({ error: 'Story not found' })
    }

    res.json(story)
  } catch (error) {
    console.error('Get story error:', error)
    res.status(500).json({ error: 'Failed to fetch story' })
  }
})

// Update story
router.put('/:id', async (req, res) => {
  try {
    const { id } = req.params
    const { content, title, audio_url } = req.body
    const userId = req.user.id

    const updateData = {
      title,
      content,
      updated_at: new Date().toISOString()
    }

    // Only include audio_url if provided
    if (audio_url !== undefined) {
      updateData.audio_url = audio_url
    }

    const { data: story, error } = await supabase
      .from('stories')
      .update(updateData)
      .eq('id', id)
      .eq('user_id', userId)
      .select()
      .single()

    if (error) {
      return res.status(404).json({ error: 'Story not found' })
    }

    res.json(story)
  } catch (error) {
    console.error('Update story error:', error)
    res.status(500).json({ error: 'Failed to update story' })
  }
})

// Save audio URL for story
router.put('/:id/audio', async (req, res) => {
  try {
    const { id } = req.params
    const { audio_url } = req.body
    const userId = req.user.id

    if (!audio_url) {
      return res.status(400).json({ error: 'Audio URL is required' })
    }

    const { data: story, error } = await supabase
      .from('stories')
      .update({
        audio_url,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .eq('user_id', userId)
      .select()
      .single()

    if (error) {
      return res.status(404).json({ error: 'Story not found' })
    }

    res.json({ message: 'Audio URL saved successfully', story })
  } catch (error) {
    console.error('Save audio URL error:', error)
    res.status(500).json({ error: 'Failed to save audio URL' })
  }
})

// Delete story
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params
    const userId = req.user.id

    const { error } = await supabase
      .from('stories')
      .delete()
      .eq('id', id)
      .eq('user_id', userId)

    if (error) {
      return res.status(404).json({ error: 'Story not found' })
    }

    res.json({ message: 'Story deleted successfully' })
  } catch (error) {
    console.error('Delete story error:', error)
    res.status(500).json({ error: 'Failed to delete story' })
  }
})

// Helper function to generate title
function generateTitle(content) {
  const sentences = content.split('.').filter(s => s.trim().length > 0)
  if (sentences.length > 0) {
    const firstSentence = sentences[0].trim()
    const words = firstSentence.split(' ').slice(0, 6)
    return words.join(' ') + (words.length < firstSentence.split(' ').length ? '...' : '')
  }
  return 'My Story'
}

// Improve story text with AI
router.post('/improve', async (req, res) => {
  try {
    const { original_text, improvement_request, story_context } = req.body
    const userId = req.user.id

    if (!original_text || !improvement_request) {
      return res.status(400).json({ error: 'Original text and improvement request are required' })
    }

    let improvedText = original_text

    try {
      // Create AI prompt for improvement
      const aiPrompt = `Sen bir yaratıcı yazarsın. Aşağıdaki hikaye metnini kullanıcının isteğine göre düzenle ve geliştir.

Hikaye Bağlamı: ${story_context || 'Genel hikaye'}

Orijinal Metin:
${original_text}

Kullanıcının İsteği:
${improvement_request}

ÖNEMLİ YAZIM KURALLARI:
- Metinde hiç tırnak işareti (") kullanma
- Konuşmaları da tırnak işareti olmadan yaz
- Doğrudan konuşmalar için sadece tire (-) kullan
- Örnek: Ali dedi ki: Merhaba nasılsın?
- Örnek: - Bugün hava çok güzel, dedi Ayşe.

Lütfen metni kullanıcının isteğine göre düzenle ve geliştir. Sadece düzenlenmiş metni döndür, başka açıklama ekleme. Metnin doğal akışını ve hikaye tarzını koru.
Tırnak işareti kesinlikle kullanma!`

      const response = await axios.post(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
        {
          contents: [{
            parts: [{ text: aiPrompt }]
          }],
          generationConfig: {
            temperature: 0.7,
            maxOutputTokens: 2048,
            topP: 0.8,
            topK: 40
          },
          safetySettings: [
            {
              category: "HARM_CATEGORY_HARASSMENT",
              threshold: "BLOCK_MEDIUM_AND_ABOVE"
            },
            {
              category: "HARM_CATEGORY_HATE_SPEECH",
              threshold: "BLOCK_MEDIUM_AND_ABOVE"
            },
            {
              category: "HARM_CATEGORY_SEXUALLY_EXPLICIT",
              threshold: "BLOCK_MEDIUM_AND_ABOVE"
            },
            {
              category: "HARM_CATEGORY_DANGEROUS_CONTENT",
              threshold: "BLOCK_MEDIUM_AND_ABOVE"
            }
          ]
        },
        {
          headers: {
            'Content-Type': 'application/json'
          }
        }
      )

      if (response.data?.candidates?.[0]?.content?.parts?.[0]?.text) {
        improvedText = response.data.candidates[0].content.parts[0].text.trim()
      } else {
        throw new Error('Invalid AI response structure')
      }
    } catch (aiError) {
      console.error('AI improvement error:', aiError.message)
      // Fallback: return original text with a simple enhancement
      improvedText = `${original_text}\n\n[AI improvement was unavailable, but your text has been preserved.]`
    }

    res.json({
      improved_text: improvedText,
      original_request: improvement_request
    })

  } catch (error) {
    console.error('Story improvement error:', error)
    res.status(500).json({ error: 'Failed to improve story text' })
  }
})

export default router