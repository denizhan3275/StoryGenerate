import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import morgan from 'morgan'
import dotenv from 'dotenv'

// Import routes
import storiesRouter from './routes/stories.js'
import favoritesRouter from './routes/favorites.js'
import testsRouter from './routes/tests.js'
import webhookRouter from './routes/n8nWebhook.js'

// Import middleware
import { authenticate } from './middleware/auth.js'
import { supabase } from './lib/supabaseClient.js'

// Load environment variables
dotenv.config()

// Validate required environment variables
if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
  console.error('⚠️  Missing required environment variables. Please check your .env file.')
  console.error('Required: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY')
  process.exit(1)
}

const app = express()
const PORT = process.env.PORT || 3001

// Middleware
app.use(helmet())
app.use(cors({
  origin: process.env.NODE_ENV === 'production' 
    ? ['https://your-domain.com'] 
    : ['http://localhost:5173', 'http://localhost:5174', 'http://localhost:5175', 'http://localhost:3000'],
  credentials: true
}))
app.use(morgan('combined'))
app.use(express.json())
app.use(express.urlencoded({ extended: true }))

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() })
})

// Root endpoint
app.get('/', (req, res) => {
  res.json({ 
    message: 'HalamStory Backend API', 
    status: 'Running',
    version: '1.0.0',
    endpoints: {
      health: '/health',
      stories: '/api/stories',
      favorites: '/api/favorites',
      tests: '/api/tests',
      webhooks: '/api/webhooks'
    }
  })
})

// Public routes (no authentication required)
app.get('/api/tests/leaderboard', async (req, res) => {
  try {
    const { data: leaderboard, error } = await supabase.rpc('get_leaderboard')
    if (error) {
      console.error('Leaderboard RPC error:', error)
      // Fallback to basic query
      const { data: fallbackData, error: fallbackError } = await supabase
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
        .limit(10)
      
      if (fallbackError) {
        return res.json([])
      }
      
      const processedData = fallbackData.map(result => ({
        username: result.profiles?.username || 'Anonymous',
        avatar_url: result.profiles?.avatar_url,
        average_score: result.score,
        total_tests: 1
      }))
      
      return res.json(processedData)
    }
    res.json(leaderboard || [])
  } catch (error) {
    console.error('Leaderboard error:', error)
    res.json([])
  }
})

// API routes
app.use('/api/stories', authenticate, storiesRouter)
app.use('/api/favorites', authenticate, favoritesRouter)
app.use('/api/tests', authenticate, testsRouter)
app.use('/api/webhooks', webhookRouter) // No auth required for webhooks

// Public routes (no authentication required)
app.get('/api/tests/leaderboard', async (req, res) => {
  try {
    const { data: leaderboard, error } = await supabase.rpc('get_leaderboard')
    if (error) throw error
    res.json(leaderboard || [])
  } catch (error) {
    console.error('Leaderboard error:', error)
    res.status(500).json({ error: 'Failed to fetch leaderboard' })
  }
})

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Error:', err)
  res.status(err.status || 500).json({
    error: err.message || 'Internal server error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  })
})

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' })
})

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`)
  console.log(`📝 Environment: ${process.env.NODE_ENV}`)
  console.log(`🔗 Health check: http://localhost:${PORT}/health`)
  console.log('🔄 Server ready to handle requests')
})

// Keep the process alive
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully')
  process.exit(0)
})

process.on('SIGINT', () => {
  console.log('SIGINT received, shutting down gracefully')
  process.exit(0)
})

export default app