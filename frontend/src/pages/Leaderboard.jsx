import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'
import './Leaderboard.css'

function Leaderboard() {
  const [leaderboard, setLeaderboard] = useState([])
  const [loading, setLoading] = useState(true)
  const [topThreeColors, setTopThreeColors] = useState([])

  useEffect(() => {
    fetchLeaderboard()
  }, [])

  const fetchLeaderboard = async () => {
    try {
      const response = await fetch('http://localhost:3001/api/tests/leaderboard')
      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.error || 'Failed to fetch leaderboard')
      }

      setLeaderboard(data || [])
      
      // Generate random colors for top three entries
      const colors = []
      for (let i = 0; i < Math.min(3, data.length); i++) {
        // Generate a random HSL color
        const hue = Math.floor(Math.random() * 360)
        const saturation = 70 + Math.floor(Math.random() * 30) // 70-100%
        const lightness = 85 + Math.floor(Math.random() * 10)  // 85-95%
        colors.push(`hsl(${hue}, ${saturation}%, ${lightness}%)`)
      }
      setTopThreeColors(colors)
    } catch (error) {
      console.error('Error fetching leaderboard:', error)
      setLeaderboard([])
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return <div className="loading">Liderlik tablosu yükleniyor...</div>
  }

  return (
    <div className="leaderboard-container">
      <h1>Liderlik Tablosu</h1>
      <p className="leaderboard-description">
        Quiz skorlarına göre en iyi performans gösterenler
      </p>

      {leaderboard.length === 0 ? (
        <div className="empty-leaderboard">
          <p>Henüz quiz sonucu yok. İlk quizi siz çözün!</p>
        </div>
      ) : (
        <div className="leaderboard-list">
          {leaderboard.map((entry, index) => (
            <div 
              key={index} 
              className={`leaderboard-entry ${index < 3 ? 'top-three' : ''}`}
              style={index < 3 ? { backgroundColor: topThreeColors[index] || '#fffbeb' } : {}}
            >
              <div className="rank">
                {index === 0 && '🥇'}
                {index === 1 && '🥈'}
                {index === 2 && '🥉'}
                {index > 2 && `#${index + 1}`}
              </div>

              <div className="user-info">
                {entry.avatar_url ? (
                  <img src={entry.avatar_url} alt="Avatar" className="user-avatar" />
                ) : (
                  <div className="user-avatar default-avatar">
                    {entry.username.charAt(0).toUpperCase()}
                  </div>
                )}
                <span className="username">{entry.username}</span>
              </div>

              <div className="stats">
                <div className="score">
                  {Math.round(entry.average_score)}%
                </div>
                <div className="test-count">
                  {entry.total_tests} quiz
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default Leaderboard