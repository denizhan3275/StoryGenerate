import { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import FlipBook from '../components/FlipBook'
import './GeneratedStoryView.css'
import axios from 'axios'
import { processTurkishTextForTTS, convertTextToSpeech } from '../translationProcessor'

function GeneratedStoryView() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [story, setStory] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [user, setUser] = useState(null)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [generatingAudio, setGeneratingAudio] = useState(false)
  const [generatingImages, setGeneratingImages] = useState(false)
  const [showFlipBook, setShowFlipBook] = useState(false)
  const [isPlayingAudio, setIsPlayingAudio] = useState(false)
  const [imageBlobs, setImageBlobs] = useState([])
  const [audioProgress, setAudioProgress] = useState('')
  const synthRef = useRef(window.speechSynthesis)
  const audioRef = useRef(null)

  // Get current user
  useEffect(() => {
    const getCurrentUser = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      setUser(user)
    }
    getCurrentUser()
  }, [])

  useEffect(() => {
    if (user && id) fetchStory()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, id])

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      imageBlobs.forEach(url => {
        try { URL.revokeObjectURL(url) } catch (e) { }
      })
    }
  }, [imageBlobs])

  const splitStoryIntoSections = (content) => {
    const paragraphs = content.split('\n').filter(p => p.trim().length > 0)
    const totalParagraphs = paragraphs.length

    if (totalParagraphs <= 3) return paragraphs

    const sectionSize = Math.ceil(totalParagraphs / 3)
    const sections = []
    sections.push(paragraphs.slice(0, sectionSize).join('\n\n'))
    sections.push(paragraphs.slice(sectionSize, sectionSize * 2).join('\n\n'))
    sections.push(paragraphs.slice(sectionSize * 2).join('\n\n'))
    return sections.filter(section => section.trim().length > 0)
  }

  const fetchStory = async () => {
    try {
      setLoading(true)
      const session = await supabase.auth.getSession()
      const response = await fetch(`http://localhost:3001/api/stories/${id}`, {
        headers: {
          Authorization: `Bearer ${session.data.session?.access_token}`
        }
      })
      if (response.ok) {
        const storyData = await response.json()
        console.log('Story data received:', storyData)
        const processedStory = await processStoryImages(storyData)
        setStory(processedStory)
      } else {
        const err = await response.json()
        setError(err.error || 'Failed to load story')
      }
    } catch (err) {
      console.error('Error fetching story:', err)
      setError('Failed to load story')
    } finally {
      setLoading(false)
    }
  }

  const addToFavorites = async () => {
    try {
      const response = await fetch('http://localhost:3001/api/favorites', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`
        },
        body: JSON.stringify({ story_id: id })
      })

      if (response.ok) {
        alert('Hikaye favorilere eklendi!')
      } else {
        const errorData = await response.json()
        alert(errorData.error || 'Favorilere eklenemedi')
      }
    } catch (err) {
      console.error('Error adding to favorites:', err)
      alert('Favorilere eklenemedi')
    }
  }

  const handleDownload = () => {
    try {
      if (!story) { alert('Kaydetilecek hikaye yok.'); return }
      const element = document.createElement('a')
      const file = new Blob([story.content || ''], { type: 'text/plain' })
      element.href = URL.createObjectURL(file)
      element.download = `${(story.title || 'story').replace(/\s+/g, '_')}_hikaye.txt`
      document.body.appendChild(element)
      element.click()
      document.body.removeChild(element)
    } catch (err) {
      console.error('handleDownload error:', err)
      alert('Dosya indirilemedi.')
    }
  }

  // n8n ile görsel oluşturma
  const generateImages = async () => {
    if (!story.content.trim()) {
      alert('Görsel oluşturmak için hikaye içeriği yok')
      return
    }

    setGeneratingImages(true)

    try {
      const response = await fetch("https://denizhan21387.app.n8n.cloud/webhook/generate-story-images", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          story_id: id,
          story_content: story.content,
          title: story.title
        })
      })

      if (!response.ok) throw new Error(`Failed: ${response.status}`)

      const responseText = await response.text()
      if (!responseText) {
        throw new Error("Empty response from n8n webhook")
      }

      let result
      try {
        result = JSON.parse(responseText)
      } catch (jsonError) {
        console.error("Invalid JSON response:", responseText)
        throw new Error("Invalid response format from n8n webhook")
      }

      console.log("Received images:", result)

      const imagesData = Array.isArray(result) ? result[0] : result

      if (!imagesData.success || !imagesData.images || imagesData.images.length === 0) {
        throw new Error("No images returned from n8n")
      }

      await insertImagesIntoStoryImmediately(imagesData.images)

    } catch (error) {
      console.error("Error generating images:", error)
      alert("Görsel oluşturma hatası: " + error.message)
    } finally {
      setGeneratingImages(false)
    }
  }

  const insertImagesIntoStoryImmediately = async (imageUrls) => {
    const imagesToInsert = imageUrls.map((imageUrl, index) => ({
      story_id: id,
      image_url: imageUrl,
      alt_text: `Image for section ${index + 1}`,
      order_index: index
    }))

    const { data, error } = await supabase.from("story_images").insert(imagesToInsert)

    if (error) {
      console.error("Error inserting images:", error)
      throw new Error("Failed to insert images into database")
    }

    const { error: updateError } = await supabase
      .from("stories")
      .update({ has_images: true })
      .eq("id", id)

    if (updateError) {
      console.error("Error updating story:", updateError)
      throw new Error("Failed to update story status")
    }

    await fetchStory()
  }

  const getImageSignedUrl = async (imageUrl) => {
    try {
      if (imageUrl.includes('supabase.co/storage')) {
        const url = new URL(imageUrl)
        const fullPath = url.pathname
        let filePathMatch = fullPath.match(/\/object\/(.+)$/)
        if (filePathMatch && filePathMatch[1]) {
          let filePath = filePathMatch[1]
          filePath = filePath.replace(/story-images\/story-images\//g, 'story-images/')
          const { data: signedUrlData, error: signedUrlError } = await supabase
            .storage
            .from('story-images')
            .createSignedUrl(filePath, 3600)
          if (signedUrlError) {
            console.error('Error getting signed URL:', signedUrlError)
            return imageUrl
          }
          return signedUrlData.signedUrl
        }
      }
      return imageUrl
    } catch (err) {
      console.error('Error processing image URL:', err)
      return imageUrl
    }
  }

  const processStoryImages = async (storyData) => {
    if (storyData?.story_images && Array.isArray(storyData.story_images)) {
      const processedStory = { ...storyData }
      processedStory.story_images = await Promise.all(
        storyData.story_images.map(async (image) => {
          if (image.image_url) {
            const signedUrl = await getImageSignedUrl(image.image_url)
            return { ...image, image_url: signedUrl }
          }
          return image
        })
      )
      return processedStory
    }
    return storyData
  }

  // Speech + Audio functions
  const speak = (text) => {
    if (synthRef.current.speaking) {
      synthRef.current.cancel()
      setIsSpeaking(false)
      return
    }
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'tr-TR'
    utterance.onend = () => setIsSpeaking(false)
    setIsSpeaking(true)
    synthRef.current.speak(utterance)
  }

  const playAudio = (audioUrl) => {
    if (isPlayingAudio && audioRef.current) {
      audioRef.current.pause()
      audioRef.current = null
      setIsPlayingAudio(false)
      return
    }
    if (audioUrl) {
      const audio = new Audio(audioUrl)
      audioRef.current = audio
      audio.play().catch(err => {
        console.error('Error playing audio:', err)
        alert('Ses çalınamadı')
        setIsPlayingAudio(false)
        audioRef.current = null
      })
      setIsPlayingAudio(true)
      audio.onended = () => { setIsPlayingAudio(false); audioRef.current = null }
      audio.onpause = () => { setIsPlayingAudio(false); audioRef.current = null }
    } else {
      alert('Bu hikaye için ses mevcut değil')
    }
  }

  // n8n ile ses oluşturma
  const generateAudio = async () => {
    if (!story.content.trim()) {
      alert('Ses oluşturmak için hikaye içeriği yok')
      return
    }

    setGeneratingAudio(true)

    try {
      const response = await fetch('https://denizhan21387.app.n8n.cloud/webhook/1233ae13-35c3-4875-8399-1a4c476765f3', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          text: story.content
        })
      })

      if (response.ok) {
        const result = await response.json()
        console.log('n8n Audio Response:', result)

        const audioData = Array.isArray(result) ? result[0] : result

        if (audioData && audioData.audioUrl) {
          try {
            const saveResponse = await fetch(`http://localhost:3001/api/stories/${id}/audio`, {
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
              fetchStory()
              alert('Ses oluşturuldu ve kaydedildi!')
            } else {
              console.warn('Failed to save audio URL to database')
              alert('Ses oluşturuldu ama veritabanına kaydedilemedi')
            }
          } catch (saveError) {
            console.error('Error saving audio URL to database:', saveError)
            alert('Ses oluşturuldu ama veritabanına kaydedilemedi')
          }
        } else {
          throw new Error('Audio URL not found in n8n response')
        }
      } else {
        throw new Error(`Failed to generate audio: ${response.status}`)
      }
    } catch (error) {
      console.error('Audio generation error:', error)
      alert(`Ses oluşturma hatası: ${error.message}`)
    } finally {
      setGeneratingAudio(false)
    }
  }

 const manuelSesEkle = async (retryCount = 0) => {
  try {
    if (!story?.content) { 
      alert('Ses oluşturmak için hikaye bulunamadı.')
      return 
    }
    
    setGeneratingAudio(true)
    setAudioProgress('Başlıyor...')

    // 1. ADIM: Çeviri yap - Yeni translation processor kullan
    setAudioProgress('Metin İngilizceye çevriliyor...')
    console.log('📥 Gönderilen Türkçe metin:', story.content.substring(0, 100) + '...')
    
    const translated = await processTurkishTextForTTS(story.content);
    console.log('✅ Çeviri tamamlandı:', translated.substring(0, 100) + '...')
    
    if (!translated) { 
      throw new Error('Çeviri başarısız.')
    }

    // 2. ADIM: TTS isteği gönder - Yeni TTS function kullan
    setAudioProgress('Ses dosyası oluşturuluyor...')
    console.log('📡 Ses oluşturma başlatılıyor...')
    
    const gradioAudioUrl = await convertTextToSpeech(translated);
    console.log('✅ Gradio ses URL bulundu:', gradioAudioUrl)

    if (!gradioAudioUrl) {
      throw new Error('Gradio ses URL\'si alınamadı')
    }

    // 3. ADIM: Veritabanına Gradio URL'ini kaydet
    setAudioProgress('Veritabanına kaydediliyor...')
    const saveResponse = await fetch(`http://localhost:3001/api/stories/${id}/audio`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`
      },
      body: JSON.stringify({
        audio_url: gradioAudioUrl
      })
    })

    if (!saveResponse.ok) {
      const errorData = await saveResponse.json()
      throw new Error(`Veritabanı hatası: ${errorData.error || 'Bilinmeyen hata'}`)
    }

    console.log('✅ Ses URL başarıyla kaydedildi:', gradioAudioUrl)
    setAudioProgress('Tamamlandı!')
    
    await fetchStory()
    
    setTimeout(() => {
      alert('✅ İngilizce ses başarıyla oluşturuldu ve kaydedildi!')
    }, 100)

  } catch (err) {
    console.error('❌ Manuel ses ekleme hatası:', err)
    // Show more user-friendly error messages
    if (err.message.includes('Session expired')) {
      // Try again up to 2 times
      if (retryCount < 2) {
        console.log(`🔁 Oturum hatası, yeniden deneme ${retryCount + 1}/2`)
        setAudioProgress('Oturum yenileniyor...')
        await new Promise(resolve => setTimeout(resolve, 2000))
        return await manuelSesEkle(retryCount + 1)
      } else {
        alert('Ses oluşturma oturumu zaman aşımına uğradı. Lütfen tekrar deneyin.')
      }
    } else {
      alert(`Ses oluşturma hatası: ${err.message || err}`)
    }
  } finally {
    setGeneratingAudio(false)
    setAudioProgress('')
  }
}

  // Manuel resim oluşturma (Gemini + Pollinations)
  const generatePromptsFromGemini = async (storyText) => {
    const prompt = `
You are a creative assistant. Split the following story into 3 parts: Beginning, Middle, and End.
For each part, provide an English image prompt in the format:

Bölüm 1 — Başlangıç

EN: [English prompt]


Bölüm 2 — Orta

EN: [English prompt]


Bölüm 3 — Son

EN: [English prompt]


Story:
${storyText}
`
    try {
      const res = await axios.post(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=AIzaSyDdFRjK1u5ynOigjDdgZF5GOLRtlVvu-EE`,
        {
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.7, maxOutputTokens: 1024, topP: 0.9, topK: 40 }
        },
        { headers: { 'Content-Type': 'application/json' } }
      )
      const generatedText = res?.data?.candidates?.[0]?.content?.parts?.[0]?.text || ''
      console.log('Generated Image Prompts:\n', generatedText)
      const enPromptRegex = /^EN:\s*(.+)$/gm
      let match
      const prompts = []
      while ((match = enPromptRegex.exec(generatedText)) !== null) {
        prompts.push(match[1].trim())
      }
      if (prompts.length === 0) {
        const parts = generatedText.split(/\n{2,}/).filter(Boolean)
        return parts.slice(0, 3).map((p, i) => (p.length ? `Illustration of: ${p.slice(0, 240)}` : `Illustration for part ${i + 1}`))
      }
      return prompts
    } catch (err) {
      console.error('Error generating prompts from Gemini:', err)
      throw err
    }
  }

  const fetchImageObjectUrl = async (promptText) => {
    const encodedPrompt = encodeURIComponent(promptText)
    const url = `https://image.pollinations.ai/prompt/${encodedPrompt}`
    const resp = await fetch(url)
    if (!resp.ok) throw new Error(`Image fetch failed: ${resp.status}`)
    const contentType = resp.headers.get('content-type') || ''
    if (!contentType.startsWith('image/')) {
      throw new Error(`Response is not image (content-type: ${contentType})`)
    }
    const blob = await resp.blob()
    const objectUrl = URL.createObjectURL(blob)
    return objectUrl
  }

  const manuelResimEkle = async () => {
    try {
      if (!story?.content) { alert('Hikaye içeriği yok.'); return }
      setGeneratingImages(true)
      imageBlobs.forEach(u => { try { URL.revokeObjectURL(u) } catch (e) { } })
      setImageBlobs([])

      const prompts = await generatePromptsFromGemini(story.content)
      console.log('Prompts:', prompts)
      if (!prompts || prompts.length === 0) {
        alert('Prompt oluşturulamadı.')
        setGeneratingImages(false)
        return
      }

      const blobs = []
      for (const promptText of prompts) {
        try {
          const objUrl = await fetchImageObjectUrl(promptText)
          blobs.push(objUrl)
          console.log('Fetched image for prompt:', promptText)
        } catch (err) {
          console.error('Error fetching image for prompt:', promptText, err)
        }
      }

      if (blobs.length === 0) {
        alert('Hiçbir görsel getirilemedi.')
      } else {
        setImageBlobs(blobs)
        alert('Görseller oluşturuldu!')
      }
    } catch (err) {
      console.error('manuelResimEkle error:', err)
      alert('Resim oluşturma hatası: ' + (err.message || err))
    } finally {
      setGeneratingImages(false)
    }
  }

  const canGenerateImages = !story?.has_images

  // UI Rendering
  if (!user) {
    return (
      <div className="generated-story-container">
        <div className="auth-required">
          <h2>Hikayeyi görüntülemek için lütfen giriş yapın</h2>
          <button onClick={() => navigate('/login')} className="auth-button">Giriş Yap</button>
        </div>
      </div>
    )
  }

  if (loading) {
    return (
      <div className="generated-story-container">
        <div className="loading">
          <div className="loading-spinner"></div>
          <p>Hikaye yükleniyor...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <div className="generated-story-container">
        <div className="error-message">
          <h2>Hata</h2>
          <p>{error}</p>
          <button onClick={() => navigate('/create-story')} className="back-button">Yeni Hikaye Oluştur</button>
        </div>
      </div>
    )
  }

  if (!story) {
    return (
      <div className="generated-story-container">
        <div className="no-story">
          <h2>Hikaye bulunamadı</h2>
          <button onClick={() => navigate('/create-story')} className="back-button">Yeni Hikaye Oluştur</button>
        </div>
      </div>
    )
  }

  return (
    <div className="generated-story-container">
      <div className="generated-story-display">
        <div style={{ justifyContent: 'center' }}>
          <h2 style={{ textAlign: 'center', width: '100%' }}>HİKAYE KİTABI</h2>
        </div>

        <div className="story-actions">
          {/* Action Group 1: Story Management */}
          <div className="button-group">
            <button onClick={addToFavorites} className="action-button favorite-button">
              ⭐ Favorilere Ekle
            </button>
            <button onClick={() => navigate(`/quiz/${id}`)} className="action-button quiz-button">
              📝 Quiz Başlat
            </button>
            <button onClick={handleDownload} className="action-button download-button">
              📥 Hikayeyi İndir
            </button>
          </div>

          {/* Action Group 2: Audio Controls */}
          <div className="button-group">
            <button onClick={() => speak(story.content)} className="action-button speak-button">
              {isSpeaking ? '🔇 Konuşmayı Durdur' : '🔊 Türkçe Dinle'}
            </button>
            
            {/* İngilizce ses dinleme - eğer ses yoksa oluştur, varsa çal */}
            {!story.audio_url ? (
              <button onClick={manuelSesEkle} disabled={generatingAudio} className="action-button generate-audio-button">
                {generatingAudio ? `🎵 ${audioProgress}` : '🎙️ İngilizce Ses Oluştur'}
              </button>
            ) : (
              <button onClick={() => playAudio(story.audio_url)} className={`action-button play-audio-button ${isPlayingAudio ? 'playing' : ''}`} disabled={generatingAudio}>
                {isPlayingAudio ? '⏹️ Durdur' : '🔊 İngilizce Dinle'}
              </button>
            )}
          </div>

          {/* Action Group 3: Image Controls */}
          <div className="button-group">
            <button onClick={manuelResimEkle} disabled={generatingImages} className="action-button image-button">
              {generatingImages ? '🖼️ Oluşturuluyor...' : '🎨 Hikayeye Resim Ekle'}
            </button>
          </div>
        </div>

        <div className="story-content-sections">
          {splitStoryIntoSections(story.content).map((sectionContent, index) => {
            let sectionImage = null
            if (story.story_images && Array.isArray(story.story_images)) {
              sectionImage = story.story_images.find(img => {
                const imgOrderIndex = typeof img.order_index === 'string' ? parseInt(img.order_index, 10) : img.order_index
                return imgOrderIndex === index
              })
            }
            const generatedImage = imageBlobs[index]
            const sectionNames = ['Beginning', 'Middle', 'End']

            return (
              <div className="story-section" key={index}>
                <div className="section-header">
                  <span className="section-number">Sayfa {index + 1}</span>
                </div>
                <div className="content-container">
                  {(sectionImage?.image_url || generatedImage) && (
                    <div className="section-image-top">
                      <img
                        src={sectionImage?.image_url || generatedImage}
                        alt={sectionImage?.alt_text || `${sectionNames[index]} hikayenin`}
                        style={{ maxWidth: '100%', borderRadius: 8, boxShadow: '0 2px 8px rgba(0,0,0,0.2)' }}
                        onError={async e => {
                          console.error('Image failed to load:', e.target.src)
                          const originalSrc = e.target.src
                          let fixedSrc = originalSrc.replace(/story-images\/story-images\//g, 'story-images/')
                          if (fixedSrc !== originalSrc) { e.target.src = fixedSrc; return }
                          if (e.target.src.includes('supabase.co/storage')) {
                            try {
                              const url = new URL(e.target.src)
                              const fullPath = url.pathname
                              const filePathMatch = fullPath.match(/\/object\/(.+)$/)
                              if (filePathMatch && filePathMatch[1]) {
                                let filePath = filePathMatch[1].replace(/story-images\/story-images\//g, 'story-images/')
                                const { data: signedUrlData, error: signedUrlError } = await supabase
                                  .storage
                                  .from('story-images')
                                  .createSignedUrl(filePath, 3600)
                                if (!signedUrlError) { e.target.src = signedUrlData.signedUrl; return }
                              }
                            } catch (authError) { console.error('Error processing signed URL:', authError) }
                          }
                          e.target.style.display = 'none'
                        }}
                        onLoad={e => { console.log('Image loaded successfully:', e.target.src) }}
                      />
                    </div>
                  )}
                  <div className="section-text">
                    {sectionContent.split('\n\n').map((paragraph, pIndex) => (
                      <p key={pIndex} className="story-paragraph">{paragraph}</p>
                    ))}
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        {showFlipBook && story && <FlipBook story={story} onClose={() => setShowFlipBook(false)} />}
      </div>
    </div>
  )
}

export default GeneratedStoryView