import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import FlipBook from '../components/FlipBook'
import './Favorites.css'

function Favorites({ user }) {
  const [favorites, setFavorites] = useState([])
  const [loading, setLoading] = useState(true)
  const [showFlipBook, setShowFlipBook] = useState(false)
  const [selectedStory, setSelectedStory] = useState(null)
  const [generatingAudio, setGeneratingAudio] = useState({}) // Track audio generation status per story
  const [isSpeaking, setIsSpeaking] = useState({}) // Track speaking status per story
  const [cardColors, setCardColors] = useState({}) // Track random colors for each card
  const synthRef = useRef(window.speechSynthesis) // For text-to-speech
  const navigate = useNavigate()

  useEffect(() => {
    if (!user) {
      navigate('/login')
      return
    }

    fetchFavorites()
  }, [user, navigate])

  const fetchFavorites = async () => {
    try {
      const { data, error } = await supabase
        .from('favorites')
        .select(`
          *,
          stories (
            id,
            title,
            content,
            created_at,
            has_images,
            characters,
            words_to_learn,
            length_choice,
            audio_url
          )
        `)
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })

      if (error) throw error

      // Transform data for easier use in CardSwiper
      const transformedData = data.map(fav => ({
        ...fav.stories,
        favoriteId: fav.id
      }))

      setFavorites(transformedData)
      
      // Generate random colors for each card
      const colors = {}
      transformedData.forEach(fav => {
        // Generate a random HSL color
        const hue = Math.floor(Math.random() * 360)
        const saturation = 70 + Math.floor(Math.random() * 30) // 70-100%
        const lightness = 40 + Math.floor(Math.random() * 20)  // 40-60%
        const alpha = 0.4 + Math.random() * 0.3 // 0.4-0.7
        colors[fav.id] = `hsla(${hue}, ${saturation}%, ${lightness}%, ${alpha})`
      })
      setCardColors(colors)
    } catch (error) {
      console.error('Error fetching favorites:', error)
    } finally {
      setLoading(false)
    }
  }

  const removeFavorite = async (favoriteId) => {
    try {
      const { error } = await supabase
        .from('favorites')
        .delete()
        .eq('id', favoriteId)

      if (error) throw error

      setFavorites(favorites.filter(fav => fav.favoriteId !== favoriteId))
    } catch (error) {
      console.error('Error removing favorite:', error)
      alert('Failed to remove favorite')
    }
  }

  const startQuiz = (storyId) => {
    navigate(`/quiz/${storyId}`)
  }

  const updateStory = (storyId) => {
    navigate(`/update-story/${storyId}`)
  }

  const generateAudio = async (storyId, storyContent, storyTitle) => {
    // Set loading state for this specific story
    setGeneratingAudio(prev => ({ ...prev, [storyId]: true }))

    try {
      // Call n8n webhook to generate audio
      const response = await fetch('https://denizhan21387.app.n8n.cloud/webhook/1233ae13-35c3-4875-8399-1a4c476765f3', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          text: storyContent
        })
      })

      if (response.ok) {
        const result = await response.json()
        console.log('n8n Audio Response:', result)

        // Handle array response format from n8n
        const audioData = Array.isArray(result) ? result[0] : result

        if (audioData && audioData.audioUrl) {
          // Save audio URL to database
          try {
            const saveResponse = await fetch(`http://localhost:3001/api/stories/${storyId}/audio`, {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`
              },
              body: JSON.stringify({
                audio_url: audioData.audioUrl
              })
            })

            if (saveResponse.ok) {
              console.log('Audio URL saved to database successfully')
              // Update the favorites list with the new audio URL
              setFavorites(prevFavorites =>
                prevFavorites.map(fav =>
                  fav.id === storyId ? { ...fav, audio_url: audioData.audioUrl } : fav
                )
              )
              // Play the audio immediately
              playAudio(audioData.audioUrl, storyTitle)
            } else {
              console.warn('Failed to save audio URL to database')
              // Still play the audio even if we couldn't save it
              playAudio(audioData.audioUrl, storyTitle)
            }
          } catch (saveError) {
            console.error('Error saving audio URL to database:', saveError)
            // Still play the audio even if we couldn't save it
            playAudio(audioData.audioUrl, storyTitle)
          }
        } else {
          throw new Error('Audio URL not found in n8n response')
        }
      } else {
        throw new Error(`Failed to generate audio: ${response.status}`)
      }
    } catch (error) {
      console.error('Audio generation error:', error)
      alert(`Failed to generate audio: ${error.message}`)
    } finally {
      // Remove loading state for this specific story
      setGeneratingAudio(prev => ({ ...prev, [storyId]: false }))
    }
  }

  const playAudio = (audioUrl, storyTitle) => {
    if (audioUrl) {
      const audio = new Audio(audioUrl)
      audio.play().catch(err => {
        console.error('Error playing audio:', err)
        alert('Failed to play audio')
      })
    } else {
      alert('No audio available for this story')
    }
  }

  const viewStory = (storyId) => {
    navigate(`/story/${storyId}`)
  }

  const viewStoryAsBook = async (storyId) => {
    try {
      // Fetch complete story data
      const response = await fetch(`http://localhost:3001/api/stories/${storyId}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`
        }
      })

      if (response.ok) {
        const storyData = await response.json()
        setSelectedStory(storyData)
        setShowFlipBook(true)
      } else {
        // Fallback to regular story view
        navigate(`/story/${storyId}`)
      }
    } catch (error) {
      console.error('Error fetching story:', error)
      navigate(`/story/${storyId}`)
    }
  }

  // Text-to-speech functionality for favorites
  const speak = (storyId, text) => {
    // Cancel if already speaking this story
    if (isSpeaking[storyId]) {
      synthRef.current.cancel();
      setIsSpeaking(prev => ({ ...prev, [storyId]: false }));
      return;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'tr-TR';
    utterance.onend = () => setIsSpeaking(prev => ({ ...prev, [storyId]: false }));
    setIsSpeaking(prev => ({ ...prev, [storyId]: true }));
    synthRef.current.speak(utterance);
  };

  // Download story as text file
  const handleDownload = (story) => {
    const element = document.createElement('a');
    const file = new Blob([story.content], { type: 'text/plain' });
    element.href = URL.createObjectURL(file);
    element.download = `${story.title.replace(/\s+/g, '_')}_hikaye.txt`;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  if (!user) {
    return null
  }

  if (loading) {
    return <div className="loading">Loading favorites...</div>
  }

  return (
    <>
      <div className="favorites-container">
        <div className="favorites-header">

        </div>

        {favorites.length === 0 ? (
          <div className="empty-state">
            <p>Henüz favori hikayeniz yok.</p>
            <button
              onClick={() => navigate('/create-story')}
              className="create-story-button"
            >
              İlk Hikayeni Oluştur
            </button>
          </div>
        ) : (
          <div className="favorites-grid">
            {favorites.map((favorite) => (
              <div 
                key={favorite.id} 
                className="story-card"
                style={{ backgroundColor: cardColors[favorite.id] || 'hsla(42, 72%, 47%, 0.4)' }}
              >
                <div className="story-header">
                  <h3>{favorite.title}</h3>
                  <button
                    onClick={() => removeFavorite(favorite.favoriteId)}
                    className="remove-button"
                    title="Favorilerden kaldır"
                  >
                      🗑️
                  </button>
                </div>

                <div className="story-content">
                  <p>{favorite.content.substring(0, 150)}...</p>
                </div>

                <div className="story-meta">
                  <span className="story-date">
                    {new Date(favorite.created_at).toLocaleDateString('tr-TR')}
                  </span>
                  {favorite.has_images && (
                    <span className="image-indicator">📸</span>
                  )}
                </div>

                <div className="story-actions">
                  <button
                    onClick={() => viewStory(favorite.id)}
                    className="view-button"
                  >
                    Hikayeyi Gör
                  </button>
                


                 
                
                  <button
                    onClick={() => updateStory(favorite.id)}
                    className="update-button"
                  >
                    Güncelle
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* FlipBook Modal */}
      {showFlipBook && selectedStory && (
        <FlipBook
          story={selectedStory}
          onClose={() => {
            setShowFlipBook(false)
            setSelectedStory(null)
          }}
        />
      )}
    </>
  )
}

export default Favorites