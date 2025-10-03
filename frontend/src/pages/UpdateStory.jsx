import { useState, useEffect } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import './UpdateStory.css'

function UpdateStory({ user }) {
  const { storyId } = useParams()
  const navigate = useNavigate()
  const [story, setStory] = useState(null)
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [aiPrompt, setAiPrompt] = useState('')
  const [selectedText, setSelectedText] = useState('')
  const [aiGenerating, setAiGenerating] = useState(false)
  const [showAiPanel, setShowAiPanel] = useState(false)
  const [messages, setMessages] = useState([])
  const [currentInput, setCurrentInput] = useState('')
  const [editingMode, setEditingMode] = useState('chat') // 'chat' or 'direct'
  const [audioUrl, setAudioUrl] = useState(null)
  const [audioLoading, setAudioLoading] = useState(false)
  const [audioError, setAudioError] = useState('')

  useEffect(() => {
    if (!user) {
      navigate('/login')
      return
    }

    fetchStory()
  }, [user, storyId, navigate])

  const fetchStory = async () => {
    try {
      const response = await fetch(`http://localhost:3001/api/stories/${storyId}`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`
        }
      })

      if (response.ok) {
        const storyData = await response.json()
        setStory(storyData)
        setTitle(storyData.title)
        setContent(storyData.content)

        // Load existing audio URL if available
        if (storyData.audio_url) {
          setAudioUrl(storyData.audio_url)
        }

        // Initialize chat with welcome message
        const welcomeMessages = [
          {
            type: 'system',
            content: `"${storyData.title}" hikayesi başarıyla yüklendi! Nasıl geliştirmek istiyorsunuz?`,
            timestamp: new Date().toLocaleTimeString()
          },
          {
            type: 'ai',
            content: `Merhaba! Ben AI yazı asistanınızım. Hikayenizi birçok şekilde geliştirmenize yardımcı olabilirim. İsteyebileceğiniz şeyler:

✨ Daha heyecanlı hale getirmek
📝 Daha fazla detay eklemek
🎭 Karakterleri geliştirmek
📚 Yazı stilini değiştirmek
🔧 Dilbilgisi ve akışı düzeltmek

Ne üzerinde çalışmak istiyorsunuz?`,
            timestamp: new Date().toLocaleTimeString()
          }
        ]

      

        setMessages(welcomeMessages)
      } else {
        throw new Error('Story not found')
      }
    } catch (err) {
      console.error('Error fetching story:', err)
      setError('Failed to load story')
    } finally {
      setLoading(false)
    }
  }

  const handleChatMessage = async () => {
    if (!currentInput.trim()) return

    const userMessage = {
      type: 'user',
      content: currentInput,
      timestamp: new Date().toLocaleTimeString()
    }

    setMessages(prev => [...prev, userMessage])
    setCurrentInput('')
    setAiGenerating(true)

    // Add typing indicator
    const typingMessage = {
      type: 'typing',
      content: 'AI is thinking...',
      timestamp: new Date().toLocaleTimeString()
    }
    setMessages(prev => [...prev, typingMessage])

    try {
      const response = await fetch('http://localhost:3001/api/stories/improve', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`
        },
        body: JSON.stringify({
          original_text: content,
          improvement_request: currentInput,
          story_context: title
        })
      })

      if (response.ok) {
        const result = await response.json()

        // Remove typing indicator and add AI response
        setMessages(prev => prev.filter(msg => msg.type !== 'typing'))

        const aiResponse = {
          type: 'ai',
          content: `İsteğinize göre hikayenizi geliştirdim: "${currentInput}". İşte güncellenmiş versiyon:`,
          timestamp: new Date().toLocaleTimeString()
        }

        const storyUpdate = {
          type: 'story',
          content: result.improved_text,
          title: title,
          timestamp: new Date().toLocaleTimeString()
        }

        setMessages(prev => [...prev, aiResponse, storyUpdate])
        setContent(result.improved_text)

      } else {
        throw new Error('Failed to improve story')
      }
    } catch (err) {
      setMessages(prev => prev.filter(msg => msg.type !== 'typing'))
      const errorMessage = {
        type: 'ai',
        content: `Üzgünüm, isteğinizi işleyemedim: ${err.message}. Lütfen farklı bir yaklaşımla tekrar deneyin.`,
        timestamp: new Date().toLocaleTimeString()
      }
      setMessages(prev => [...prev, errorMessage])
    } finally {
      setAiGenerating(false)
    }
  }

  const handleQuickAction = (action) => {
    setCurrentInput(action)
  }

  const handleSaveStory = async () => {
    setSaving(true)
    try {
      const response = await fetch(`http://localhost:3001/api/stories/${storyId}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`
        },
        body: JSON.stringify({
          title: title.trim(),
          content: content.trim()
        })
      })

      if (response.ok) {
        const successMessage = {
          type: 'system',
          content: '✅ Hikaye başarıyla kaydedildi!',
          timestamp: new Date().toLocaleTimeString()
        }
        setMessages(prev => [...prev, successMessage])

        setTimeout(() => {
          navigate('/favorites')
        }, 1500)
      } else {
        throw new Error('Failed to save story')
      }
    } catch (err) {
      const errorMessage = {
        type: 'system',
        content: `❌ Hikaye kaydedilirken hata: ${err.message}`,
        timestamp: new Date().toLocaleTimeString()
      }
      setMessages(prev => [...prev, errorMessage])
    } finally {
      setSaving(false)
    }
  }

  const handleGenerateAudio = async () => {
    if (!content.trim()) {
      setAudioError('Sesli anlatım için hikaye içeriği yok')
      return
    }

    setAudioLoading(true)
    setAudioError('')
    setAudioUrl(null)

    // Add loading message in chat mode
    if (editingMode === 'chat') {
      const loadingMessage = {
        type: 'system',
        content: '🎵 Sesli anlatım oluşturuluyor...',
        timestamp: new Date().toLocaleTimeString()
      }
      setMessages(prev => [...prev, loadingMessage])
    }

    try {
      const response = await fetch('https://denizhan21387.app.n8n.cloud/webhook/1233ae13-35c3-4875-8399-1a4c476765f3', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          text: content
        })
      })

      if (response.ok) {
        const result = await response.json()
        console.log('n8n Audio Response:', result)

        // Handle array response format from n8n
        const audioData = Array.isArray(result) ? result[0] : result

        if (audioData && audioData.audioUrl) {
          setAudioUrl(audioData.audioUrl)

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
            } else {
              console.warn('Failed to save audio URL to database')
            }
          } catch (saveError) {
            console.error('Error saving audio URL to database:', saveError)
          }

          if (editingMode === 'chat') {
            const successMessage = {
              type: 'system',
              content: '🎉 Sesli anlatım hazır! Dinlemek için butona tıklayın.',
              timestamp: new Date().toLocaleTimeString()
            }
            setMessages(prev => [...prev, successMessage])
          }
        } else {
          throw new Error('n8n yanıtında ses URL\'si bulunamadı')
        }
      } else {
        throw new Error(`Ses oluşturulamadı: ${response.status}`)
      }
    } catch (err) {
      console.error('Audio generation error:', err)
      const errorMsg = `Ses oluşturulamadı: ${err.message}`
      setAudioError(errorMsg)

      if (editingMode === 'chat') {
        const errorMessage = {
          type: 'system',
          content: `❌ ${errorMsg}`,
          timestamp: new Date().toLocaleTimeString()
        }
        setMessages(prev => [...prev, errorMessage])
      }
    } finally {
      setAudioLoading(false)
    }
  }

  const handlePlayAudio = () => {
    if (audioUrl) {
      // Create audio element and play
      const audio = new Audio(audioUrl)
      audio.play().catch(err => {
        console.error('Error playing audio:', err)
        setAudioError('Ses oynatılamadı')
      })
    }
  }

  const handleDownloadAudio = () => {
    if (audioUrl) {
      // Create download link
      const link = document.createElement('a')
      link.href = audioUrl
      link.download = `${title.replace(/[^a-z0-9]/gi, '_').toLowerCase()}_narration.wav`
      document.body.appendChild(link)
      link.click()
      document.body.removeChild(link)
    }
  }

  if (!user) {
    return null
  }

  if (loading) {
    return (
      <div className="update-story-chat-container">
        <div className="chat-header">
          <div className="chat-title">Hikaye Yükleniyor...</div>
        </div>
        <div className="chat-messages">
          <div className="typing-indicator">
          
            <div className="typing-dots">
              <div className="typing-dot"></div>
              <div className="typing-dot"></div>
              <div className="typing-dot"></div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (error && !story) {
    return (
      <div className="update-story-chat-container">
        <div className="chat-header">
          <button onClick={() => navigate('/favorites')} className="back-button">
            ←
          </button>
          <div className="chat-title">Hikaye Yükleme Hatası</div>
        </div>
        <div className="chat-messages">
          <div className="message-bubble message-system">
            <div className="status-message status-error">
              {error}
            </div>
            <button onClick={() => navigate('/favorites')} className="action-btn">
              Favorilere Dön
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="update-story-chat-container">
      {/* Header */}
      <div className="chat-header">
        <div className="header-left">
          <button onClick={() => navigate('/favorites')} className="back-button">
            ←
          </button>
        </div>
        <div className="header-center">
          <div className="mode-toggle">
            <button
              className={`toggle-btn ${editingMode === 'chat' ? 'active' : ''}`}
              onClick={() => setEditingMode('chat')}
            >
              💬 AI Sohbet
            </button>
            <button
              className={`toggle-btn ${editingMode === 'direct' ? 'active' : ''}`}
              onClick={() => setEditingMode('direct')}
            >
              ✏️ Direkt Düzenleme
            </button>
          </div>
        </div>
      </div>

      {/* Messages Area / Direct Edit Area */}
      {editingMode === 'chat' ? (
        <div className="chat-messages">
          {messages.map((message, index) => {
            if (message.type === 'typing') {
              return (
                <div key={index} className="message-bubble message-ai">
                  <div className="typing-indicator">
                    <span>AI düşünüyor</span>
                    <div className="typing-dots">
                      <div className="typing-dot"></div>
                      <div className="typing-dot"></div>
                      <div className="typing-dot"></div>
                    </div>
                  </div>
                </div>
              )
            }

            if (message.type === 'story') {
              return (
                <div key={index} className="message-bubble message-ai">
                  <div className="message-header">
                    <div className="message-avatar">📋</div>
                    <span>Güncellenmiş Hikaye</span>
                    <span style={{ marginLeft: 'auto', fontSize: '0.75rem' }}>{message.timestamp}</span>
                  </div>
                  <div className="story-display">
                    <div className="story-title-display">{message.title}</div>
                    <div className="story-content-display">{message.content}</div>
                  </div>
                </div>
              )
            }

            return (
              <div key={index} className={`message-bubble message-${message.type}`}>
                <div className="message-header">
                
                 
                  <span style={{ marginLeft: 'auto', fontSize: '0.75rem' }}>{message.timestamp}</span>
                </div>
                <div style={{ whiteSpace: 'pre-wrap' }}>{message.content}</div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="direct-edit-area">
          <div className="edit-form">
            <div className="form-section">
              <label htmlFor="title">Hikaye Başlığı</label>
              <input
                id="title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Hikaye başlığınızı girin..."
                className="title-input"
                maxLength={100}
              />
            </div>

            <div className="form-section">
              <label htmlFor="content">Hikaye İçeriği</label>
              <div className="editor-wrapper">
                <textarea
                  id="content"
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  placeholder="Hikaye içeriğinizi yazın veya düzenleyin..."
                  className="story-editor"
                  rows={20}
                />
                <div className="editor-info">
                  <span className="character-count">{content.length} karakter</span>
                  <span className="word-count">{content.split(/\s+/).filter(word => word.length > 0).length} kelime</span>
                </div>
              </div>
            </div>

            {/* AI Quick Help in Direct Mode */}
             </div>
        </div>
      )}

      {/* Input Area - Only show in chat mode */}
      {editingMode === 'chat' && (
        <div className="chat-input-area">
          {/* Quick Actions */}
          <div className="quick-actions">
            <div className="quick-action" onClick={() => handleQuickAction('Daha heyecanlı ve dramatik yap')}>
              ✨ Daha Heyecanlı
            </div>
            <div className="quick-action" onClick={() => handleQuickAction('Daha fazla karakter detayı ve betimleme ekle')}>
              📝 Detay Ekle
            </div>
            <div className="quick-action" onClick={() => handleQuickAction('Yazı stilini ve akışını iyileştir')}>
              ✍️ Stil İyileştir
            </div>
            <div className="quick-action" onClick={() => handleQuickAction('Daha kısa ve öz yap')}>
              ✂️ Kısalt
            </div>
            <div className="quick-action" onClick={() => handleQuickAction('Dilbilgisi ve yazımı düzelt')}>
              🔧 Dilbilgisi Düzelt
            </div>

          </div>

          <div className="input-container">
            <textarea
              className="chat-input"
              value={currentInput}
              onChange={(e) => setCurrentInput(e.target.value)}
              onKeyPress={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault()
                  handleChatMessage()
                }
              }}
              placeholder="..."
              disabled={aiGenerating}
              rows={1}
            />

            <div className="action-buttons">
              <button
                className="action-btn"
                onClick={handleChatMessage}
                disabled={aiGenerating || !currentInput.trim()}
              >
                {aiGenerating ? (
                  <>
                    <div className="typing-dots">
                      <div className="typing-dot"></div>
                      <div className="typing-dot"></div>
                      <div className="typing-dot"></div>
                    </div>
                    İyileştiriliyor...
                  </>
                ) : (
                  <>✨ İyileştir</>
                )}
              </button>

              <button
                className="action-btn secondary"
                onClick={handleSaveStory}
                disabled={saving || !content.trim()}
              >
                {saving ? '💾 Kaydediliyor...' : '💾 Hikayeyi Kaydet'}
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Save Button for Direct Edit Mode */}
      {editingMode === 'direct' && (
        <div className="direct-save-area">
          <div className="save-container">
            <button
              className="action-btn secondary"
              onClick={() => navigate('/favorites')}
              disabled={saving}
            >
              ← İptal
            </button>
            <button
              className="action-btn"
              onClick={handleSaveStory}
              disabled={saving || !title.trim() || !content.trim()}
            >
              {saving ? '💾 Kaydediliyor...' : '💾 Hikayeyi Kaydet'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default UpdateStory