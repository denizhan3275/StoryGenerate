import { BrowserRouter as Router, Routes, Route } from 'react-router-dom'
import { useState, useEffect } from 'react'
import { supabase } from './lib/supabase'
import Header from './components/Header'
import ClearPage from './pages/clearPage' // <-- Add this import
import Home from './pages/Home'
import Login from './pages/Login'
import SignUp from './pages/SignUp'
import MyAccount from './pages/MyAccount'
import CreateStory from './pages/CreateStory'
import UpdateStory from './pages/UpdateStory'
import GeneratedStoryView from './pages/GeneratedStoryView'
import Favorites from './pages/Favorites'
import Leaderboard from './pages/Leaderboard'
import Quiz from './pages/Quiz'
import './App.css'

function App() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // Get initial session
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null)
      setLoading(false)
    })

    // Listen for auth changes
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      setUser(session?.user ?? null)

      // Handle email confirmation
      if (event === 'SIGNED_IN' && session?.user) {
        // User successfully confirmed email or logged in
        console.log('User signed in:', session.user.email)
      }

      if (event === 'TOKEN_REFRESHED') {
        console.log('Token refreshed')
      }
    })

    return () => subscription.unsubscribe()
  }, [])

  if (loading) {
    return <div className="loading">Loading...</div>
  }

  return (
    <Router>
      <div className="app">
        <Header user={user} />
        <main className="main-content">
         
          <Routes>
            <Route path="/" element={<Home user={user} />} />
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<SignUp />} />
            <Route path="/account" element={<MyAccount user={user} />} />
            <Route path="/create-story" element={<CreateStory user={user} />} />
            <Route path="/update-story/:storyId" element={<UpdateStory user={user} />} />
            <Route path="/story/:id" element={<GeneratedStoryView user={user} />} />
            <Route path="/favorites" element={<Favorites user={user} />} />
            <Route path="/leaderboard" element={<Leaderboard />} />
            <Route path="/quiz/:storyId" element={<Quiz user={user} />} />
            <Route path="/clear" element={<ClearPage />} /> {/* <-- Add this route */}
          </Routes>
        </main>
      </div>
    </Router>
  )
}

export default App