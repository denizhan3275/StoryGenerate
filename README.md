# Story Creator App

A React-based story creation application with AI-powered story generation, quizzes, and user management.

## Project Structure

```
project-root/
├─ frontend/         # React + Vite frontend
│  ├─ src/
│  │  ├─ components/
│  │  ├─ pages/
│  │  ├─ lib/
│  │  └─ App.jsx
│  └─ package.json
└─ backend/         # Node.js + Express backend
   ├─ src/
   │  ├─ routes/
   │  ├─ lib/
   │  ├─ middleware/
   │  └─ index.js
   ├─ database_schema.sql
   └─ package.json
```

## Features

### Frontend Features
- **Authentication**: Sign up, login, logout with Supabase Auth
- **Story Creation**: Create stories with AI enhancement using Gemini API
- **Word Learning**: Select words to incorporate into stories
- **Character Selection**: Choose from predefined characters or add custom ones
- **Story Length Options**: Short, medium, or long stories
- **Voice Input**: Speech-to-text for story narration
- **Image Generation**: Option to generate stories with images (via n8n workflow)
- **Favorites**: Save and manage favorite stories
- **Quizzes**: Take quizzes based on stories with 5-minute timer
- **Leaderboard**: View top performers based on quiz scores
- **User Profile**: Manage account information and avatar

### Backend Features
- **Story API**: Generate, read, update, delete stories
- **Favorites API**: Add/remove stories from favorites
- **Quiz API**: Generate questions and submit answers
- **Leaderboard**: Ranked user scores
- **n8n Webhook**: Receive generated images from automation
- **Authentication Middleware**: JWT token validation
- **Database Integration**: Full Supabase integration with RLS

## Setup Instructions

### Prerequisites
- Node.js (v18 or higher)
- npm or yarn
- Supabase account
- Gemini AI API key
- n8n instance (optional, for image generation)

### Database Setup

1. Create a new Supabase project
2. In the Supabase dashboard, go to SQL Editor
3. Copy and paste the content from `backend/database_schema.sql`
4. Execute the SQL to create all tables, indexes, policies, and functions

### Backend Setup

1. Navigate to the backend directory:
   ```bash
   cd backend
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Create a `.env` file with the following variables:
   ```env
   PORT=3001
   NODE_ENV=development
   
   # Supabase Configuration
   SUPABASE_URL=your_supabase_project_url
   SUPABASE_SERVICE_ROLE_KEY=your_supabase_service_role_key
   
   # Gemini AI Configuration
   GEMINI_API_KEY=your_gemini_api_key
   
   # n8n Webhook Configuration (Optional)
   N8N_WEBHOOK_URL=your_n8n_webhook_url
   N8N_WEBHOOK_SECRET=your_webhook_secret
   ```

4. Start the development server:
   ```bash
   npm run dev
   ```

The backend will be available at `http://localhost:3001`

### Frontend Setup

1. Navigate to the frontend directory:
   ```bash
   cd frontend
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Create a `.env` file with the following variables:
   ```env
   VITE_SUPABASE_URL=your_supabase_project_url
   VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
   ```

4. Start the development server:
   ```bash
   npm run dev
   ```

The frontend will be available at `http://localhost:5173`

## API Documentation

### Authentication
All API endpoints (except webhooks) require a valid JWT token in the Authorization header:
```
Authorization: Bearer <your_jwt_token>
```

### Stories API

#### POST `/api/stories/generate`
Generate a new story with AI enhancement.

**Request Body:**
```json
{
  "prompt": "Once upon a time...",
  "words": ["happy", "brave", "adventure"],
  "length_choice": "medium",
  "characters": ["Princess", "Dragon"],
  "images": true
}
```

#### GET `/api/stories/:id`
Get a specific story by ID.

#### PUT `/api/stories/:id`
Update a story.

#### DELETE `/api/stories/:id`
Delete a story.

### Favorites API

#### POST `/api/favorites`
Add a story to favorites.

#### GET `/api/favorites`
Get user's favorite stories.

#### DELETE `/api/favorites/:id`
Remove a story from favorites.

### Tests/Quiz API

#### POST `/api/tests/generate`
Generate quiz questions for a story.

#### POST `/api/tests/:testId/submit`
Submit quiz answers.

#### GET `/api/tests/leaderboard`
Get the leaderboard.

### Webhooks

#### POST `/api/webhooks/n8n`
Receive generated images from n8n automation.

## Environment Variables

### Backend
- `PORT`: Server port (default: 3001)
- `NODE_ENV`: Environment (development/production)
- `SUPABASE_URL`: Your Supabase project URL
- `SUPABASE_SERVICE_ROLE_KEY`: Supabase service role key
- `GEMINI_API_KEY`: Google Gemini AI API key
- `N8N_WEBHOOK_URL`: n8n webhook URL for image processing
- `N8N_WEBHOOK_SECRET`: Secret for webhook verification

### Frontend
- `VITE_SUPABASE_URL`: Your Supabase project URL
- `VITE_SUPABASE_ANON_KEY`: Supabase anonymous key

## Usage Guide

### Getting Started
1. Sign up for a new account or log in
2. Click "Start Creating a Story" on the home page
3. Write your story or use the microphone for voice input
4. Select learning words from different categories
5. Choose story length (short, medium, long)
6. Select characters or add custom ones
7. Choose to generate with or without images
8. Wait for AI to enhance your story

### Taking Quizzes
1. Go to "My Favorites" to see your saved stories
2. Click "Start Quiz" on any story
3. Answer 10 multiple-choice questions
4. Complete within the 5-minute time limit
5. View your score and see your ranking on the leaderboard

### Managing Stories
- **View Stories**: All generated stories are automatically saved
- **Add to Favorites**: Click the heart icon to save stories
- **Update Stories**: Edit story content from the favorites page
- **Delete Stories**: Remove unwanted stories

## Troubleshooting

### Common Issues

1. **Database Connection Error**
   - Verify Supabase URL and keys are correct
   - Check that RLS policies are properly set up

2. **AI Generation Fails**
   - Verify Gemini API key is valid and has quota
   - Check network connectivity

3. **Authentication Issues**
   - Ensure JWT tokens are being passed correctly
   - Verify Supabase auth configuration

4. **CORS Errors**
   - Check that frontend URL is whitelisted in backend CORS settings

### Development Tips

- Use browser developer tools to inspect network requests
- Check server logs for detailed error messages
- Verify database policies allow the intended operations
- Test API endpoints directly using tools like Postman

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## License

This project is licensed under the MIT License.