import express from 'express'
import { supabase } from '../lib/supabaseClient.js'
import axios from 'axios'
import { v4 as uuidv4 } from 'uuid'

const router = express.Router()

// Generate quiz questions for a story
router.post('/generate', async (req, res) => {
  try {
    const { story_id } = req.body
    const userId = req.user.id

    if (!story_id) {
      return res.status(400).json({ error: 'Story ID is required' })
    }

    // Get the story
    const { data: story, error: storyError } = await supabase
      .from('stories')
      .select('*')
      .eq('id', story_id)
      .eq('user_id', userId)
      .single()

    if (storyError || !story) {
      return res.status(404).json({ error: 'Story not found' })
    }

    // Generate questions using AI
    let questions = []
    try {
      const aiPrompt = `Sen bir öğretmensin. Aşağıdaki hikayeyi oku ve bu hikaye hakkında 10 adet çoktan seçmeli soru hazırla. 
        Her sorunun 4 şıkkı olmalı ve doğru cevabı belirtmelisin.

        Hikaye:
        ${story.content}

        Soruları şu formatta hazırla ve yanıtla:
        [
            {
                "question": "Soru metni",
                "options": ["A şıkkı", "B şıkkı", "C şıkkı", "D şıkkı"],
                "correct_answer": 0
            }
        ]

        Sadece JSON formatında yanıt ver, başka açıklama ekleme.
        Sorular hikayenin içeriğine dayalı olmalı ve ${story.words_to_learn?.join(', ') || 'genel kelimeler'} kelimelerini de içermelidir.`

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

      const generatedText = response.data.candidates[0].content.parts[0].text
      // Extract JSON from the response
      const jsonMatch = generatedText.match(/\[.*\]/s)
      if (jsonMatch) {
        questions = JSON.parse(jsonMatch[0])
      }
    } catch (aiError) {
      console.error('AI question generation error:', aiError)
      // Fallback questions
      questions = generateFallbackQuestions(story)
    }

    // Ensure we have exactly 10 questions
    if (questions.length < 10) {
      const fallbackQuestions = generateFallbackQuestions(story)
      questions = [...questions, ...fallbackQuestions].slice(0, 10)
    } else if (questions.length > 10) {
      questions = questions.slice(0, 10)
    }

    // Create test record
    const testId = uuidv4()
    const { data: test, error: testError } = await supabase
      .from('tests')
      .insert([
        {
          id: testId,
          story_id: story_id,
          title: `${story.title} - Quiz`,
          questions: questions
        }
      ])
      .select()
      .single()

    if (testError) {
      throw testError
    }

    res.json({
      id: testId,
      story_id: story_id,
      questions: questions
    })

  } catch (error) {
    console.error('Generate test error:', error)
    res.status(500).json({ error: 'Failed to generate test' })
  }
})

// Submit test answers
router.post('/:testId/submit', async (req, res) => {
  try {
    const { testId } = req.params
    const { answers, duration_seconds } = req.body
    const userId = req.user.id

    if (!answers || !Array.isArray(answers)) {
      return res.status(400).json({ error: 'Answers array is required' })
    }

    // Get the testS
    const { data: test, error: testError } = await supabase
      .from('tests')
      .select('*')
      .eq('id', testId)
      .single()

    if (testError || !test) {
      return res.status(404).json({ error: 'Test not found' })
    }

    // Calculate score
    let correctAnswers = 0
    const questions = test.questions
    
    for (let i = 0; i < questions.length; i++) {
      if (answers[i] === questions[i].correct_answer) {
        correctAnswers++
      }
    }

    const score = Math.round((correctAnswers / questions.length) * 100)

    // Save test result
    const { data: result, error: resultError } = await supabase
      .from('test_results')
      .insert([
        {
          id: uuidv4(),
          test_id: testId,
          user_id: userId,
          answers: answers,
          score: score,
          duration_seconds: duration_seconds || 0
        }
      ])
      .select()
      .single()

    if (resultError) {
      throw resultError
    }

    res.json({
      score: score,
      correct_answers: correctAnswers,
      total_questions: questions.length,
      duration_seconds: duration_seconds || 0
    })

  } catch (error) {
    console.error('Submit test error:', error)
    res.status(500).json({ error: 'Failed to submit test' })
  }
})

// Get leaderboard
router.get('/leaderboard', async (req, res) => {
  try {
    // Try to use RPC function first
    let { data: leaderboard, error } = await supabase
      .rpc('get_leaderboard')

    if (error) {
      console.log('RPC function not available, using fallback query')
      // Fallback query
      const { data: results, error: fallbackError } = await supabase
        .from('test_results')
        .select(`
          score,
          user_id,
          profiles!inner (
            username,
            avatar_url
          )
        `)
        .order('score', { ascending: false })
        .limit(50)

      if (fallbackError) {
        throw fallbackError
      }

      // Process results to get average scores per user
      const userScores = {}
      results.forEach(result => {
        const userId = result.user_id
        if (!userScores[userId]) {
          userScores[userId] = {
            username: result.profiles.username || 'Anonymous',
            avatar_url: result.profiles.avatar_url,
            scores: [],
            total_tests: 0
          }
        }
        userScores[userId].scores.push(result.score)
        userScores[userId].total_tests++
      })

      leaderboard = Object.values(userScores).map(user => ({
        username: user.username,
        avatar_url: user.avatar_url,
        average_score: Math.round(user.scores.reduce((a, b) => a + b, 0) / user.scores.length),
        total_tests: user.total_tests
      })).sort((a, b) => b.average_score - a.average_score).slice(0, 10)
    }

    res.json(leaderboard)
  } catch (error) {
    console.error('Get leaderboard error:', error)
    res.status(500).json({ error: 'Failed to fetch leaderboard' })
  }
})

// Helper function to generate fallback questions
function generateFallbackQuestions(story) {
  const fallbackQuestions = [
    {
      question: "Bu hikayenin ana konusu nedir?",
      options: ["Macera", "Dostluk", "Öğrenme", "Hepsi"],
      correct_answer: 3
    },
    {
      question: "Hikayedeki ana karakterler kimlerdir?",
      options: [
        story.characters?.[0] || "Karakter 1",
        story.characters?.[1] || "Karakter 2", 
        "Her iki karakter",
        "Bilinmiyor"
      ],
      correct_answer: 2
    },
    {
      question: "Bu hikayeden ne öğrendiniz?",
      options: ["Hiçbir şey", "Yeni kelimeler", "Hayat dersleri", "Hem kelimeler hem dersler"],
      correct_answer: 3
    },
    {
      question: "Hikayeyi nasıl tanımlarsınız?",
      options: ["Sıkıcı", "Heyecan verici", "Eğitici", "Hem heyecan verici hem eğitici"],
      correct_answer: 3
    },
    {
      question: "Bu hikayeyi özel yapan nedir?",
      options: ["Karakterler", "Olay örgüsü", "Dersler", "Her şey"],
      correct_answer: 3
    },
    {
      question: "Bu hikayeyi arkadaşlarınıza tavsiye eder misiniz?",
      options: ["Hayır", "Belki", "Evet", "Kesinlikle evet"],
      correct_answer: 3
    },
    {
      question: "Bu hikaye hangi türe aittir?",
      options: ["Macera", "Eğitici", "Fantastik", "Karma tür"],
      correct_answer: 3
    },
    {
      question: "Hikaye size nasıl hissettirdi?",
      options: ["Üzgün", "Mutlu", "Heyecanlı", "İlhamlı"],
      correct_answer: 3
    },
    {
      question: "Hikayenin en önemli kısmı hangisidir?",
      options: ["Başlangıç", "Orta kısım", "Son", "Tüm hikaye"],
      correct_answer: 3
    },
    {
      question: "Hikayede neyi değiştirirdiniz?",
      options: ["Her şeyi", "Hiçbir şeyi", "Daha fazla karakter eklemek", "Daha uzun yapmak"],
      correct_answer: 1
    }
  ]

  return fallbackQuestions
}

export default router