import { useState, useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import FlipBook from '../components/FlipBook'
import './CreateStory.css'

const WORD_CATEGORIES = {
  emotions: ['mutlu', 'üzgün', 'kızgın', 'heyecanlı', 'gergin', 'gururlu', 'utangaç', 'cesur'],
  shapes: ['daire', 'üçgen', 'kare', 'dikdörtgen', 'yıldız', 'kalp', 'elmas', 'oval'],
  colors: ['kırmızı', 'mavi', 'yeşil', 'sarı', 'mor', 'turuncu', 'pembe', 'kahverengi'],
  animals: ['kedi', 'köpek', 'kuş', 'balık', 'fil', 'aslan', 'maymun', 'tavşan'],
  actions: ['koşmak', 'zıplamak', 'yüzmek', 'uçmak', 'dans etmek', 'şarkı söylemek', 'gülmek', 'tırmanmak']
}

const CATEGORY_LABELS = {
  emotions: 'Duygular',
  shapes: 'Şekiller',
  colors: 'Renkler',
  animals: 'Hayvanlar',
  actions: 'Eylemler'
}

const STORY_LENGTHS = [
  { value: 'short', label: 'Kısa', description: '1-2 paragraf' },
  { value: 'medium', label: 'Orta', description: '3-4 paragraf' },
  { value: 'long', label: 'Uzun', description: '5+ paragraf' }
]

const DEFAULT_CHARACTERS = [
  'Prenses', 'Şövalye', 'Ejderha', 'Büyücü', 'Peri', 'Korsan', 'Robot', 'Astronot',
  'Dedektif', 'Öğretmen', 'Doktor', 'Aşçı', 'Sanatçı', 'Müzisyen'
]

function CreateStory({ user }) {
  const [storyText, setStoryText] = useState('')
  const [selectedWords, setSelectedWords] = useState([])
  const [storyLength, setStoryLength] = useState('medium')
  const [selectedCharacters, setSelectedCharacters] = useState([])
  const [customCharacter, setCustomCharacter] = useState('')
  const [loading, setLoading] = useState(false)
  const [isListening, setIsListening] = useState(false)
  const [generatedStory, setGeneratedStory] = useState(null)
  const [showFlipBook, setShowFlipBook] = useState(false)
  const [generatingImages, setGeneratingImages] = useState(false) // For tracking image generation status
  const [isSpeaking, setIsSpeaking] = useState(false) // For text-to-speech
  const synthRef = useRef(window.speechSynthesis) // For text-to-speech
  const navigate = useNavigate()

  const splitStoryIntoSections = (content) => {
    // Split story into 3 main sections to match n8n's 3 generated images
    // Beginning, Middle, End - each will have its corresponding image
    const paragraphs = content.split('\n').filter(p => p.trim().length > 0)
    const totalParagraphs = paragraphs.length

    if (totalParagraphs <= 3) {
      // If we have 3 or fewer paragraphs, each becomes a section
      return paragraphs
    }

    // Calculate section sizes (roughly equal)
    const sectionSize = Math.ceil(totalParagraphs / 3)
    const sections = []

    // Section 1: Beginning (order_index 0)
    const beginningParagraphs = paragraphs.slice(0, sectionSize)
    sections.push(beginningParagraphs.join('\n\n'))

    // Section 2: Middle (order_index 1)
    const middleParagraphs = paragraphs.slice(sectionSize, sectionSize * 2)
    sections.push(middleParagraphs.join('\n\n'))

    // Section 3: End (order_index 2)
    const endParagraphs = paragraphs.slice(sectionSize * 2)
    sections.push(endParagraphs.join('\n\n'))

    return sections.filter(section => section.trim().length > 0)
  }

  const handleWordToggle = (word) => {
    setSelectedWords(prev =>
      prev.includes(word)
        ? prev.filter(w => w !== word)
        : [...prev, word]
    )
  }

  const handleCharacterToggle = (character) => {
    setSelectedCharacters(prev =>
      prev.includes(character)
        ? prev.filter(c => c !== character)
        : [...prev, character]
    )
  }

  const addCustomCharacter = () => {
    const trimmed = customCharacter.trim();
    if (trimmed && !selectedCharacters.includes(trimmed)) {
      setSelectedCharacters(prev => [...prev, trimmed]);
      setCustomCharacter('');
    }
  };

  const startVoiceRecording = () => {
    if ('webkitSpeechRecognition' in window) {
      const recognition = new window.webkitSpeechRecognition()
      recognition.continuous = true
      recognition.interimResults = true
      recognition.lang = 'tr-TR' // Set language to Turkish

      recognition.onstart = () => setIsListening(true)
      recognition.onend = () => setIsListening(false)

      recognition.onresult = (event) => {
        const transcript = Array.from(event.results)
          .map(result => result[0].transcript)
          .join('')
        setStoryText(transcript)
      }

      recognition.start()
    } else {
      alert('Ses tanıma tarayıcınızda desteklenmiyor.')
    }
  }

  const handleStoryImages = async (storyId, storyContent, storyTitle) => {
    // Set loading state for image generation
    setGeneratingImages(true);

    try {
      // Call n8n webhook to generate images
      const response = await fetch("https://denizhan21387.app.n8n.cloud/webhook/generate-story-images", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          story_id: storyId,
          story_content: storyContent,
          title: storyTitle
        })
      });

      if (!response.ok) throw new Error(`Failed: ${response.status}`);

      // Check if response has content before parsing JSON
      const responseText = await response.text();
      if (!responseText) {
        throw new Error("Empty response from n8n webhook");
      }

      let result;
      try {
        result = JSON.parse(responseText);
      } catch (jsonError) {
        console.error("Invalid JSON response:", responseText);
        throw new Error("Invalid response format from n8n webhook");
      }

      console.log("Received images:", result);

      // Handle array response format from n8n
      // The response is an array with two objects:
      // [0]: { success: true, images: [...] }
      // [1]: { storyId: "..." }
      const imagesData = Array.isArray(result) ? result[0] : result;

      if (!imagesData.success || !imagesData.images || imagesData.images.length === 0) {
        throw new Error("No images returned from n8n");
      }

      // Refresh the story data to show the newly generated images
      // Since we received the images directly from n8n, we can update the UI immediately
      // and then fetch the updated story data in the background

      // Create story_images array from the received images
      const storyImages = imagesData.images.map((imageUrl, index) => ({
        image_url: imageUrl,
        alt_text: `Image for section ${index + 1}`,
        order_index: index
      }));

      // Update the generated story with the new images
      setGeneratedStory(prevStory => ({
        ...prevStory,
        story_images: storyImages,
        has_images: true
      }));

      // Also fetch the updated story data from the backend to ensure consistency
      // We do this in the background without blocking the UI update
      setTimeout(async () => {
        try {
          const storyResponse = await fetch(`http://localhost:3001/api/stories/${storyId}`, {
            method: 'GET',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`
            }
          });

          if (storyResponse.ok) {
            const storyData = await storyResponse.json();
            // Only update if we got different data from the backend
            if (JSON.stringify(storyData) !== JSON.stringify(generatedStory)) {
              setGeneratedStory(storyData);
            }
          }
        } catch (error) {
          console.error('Background fetch error:', error);
          // We don't alert the user for background fetch errors since UI is already updated
        }
      }, 1000);

    } catch (error) {
      console.error("Error generating images:", error);
      alert("Failed to generate images: " + error.message);
    } finally {
      setGeneratingImages(false);
    }
  };

  const generateStory = async (withImages = false) => {
    if (!user) {
      navigate('/login')
      return
    }

    if (!storyText.trim()) {
      alert('Lütfen önce bir hikaye yazın veya kaydedin')
      return
    }

    setLoading(true)
    try {
      const response = await fetch('http://localhost:3001/api/stories/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`
        },
        body: JSON.stringify({
          prompt: storyText,
          words: selectedWords,
          length_choice: storyLength,
          characters: selectedCharacters,
          images: withImages
        })
      })

      const result = await response.json()

      if (response.ok) {
        // Fetch the complete story data for display
        const storyResponse = await fetch(`http://localhost:3001/api/stories/${result.id}`, {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`
          }
        })

        if (storyResponse.ok) {
          const storyData = await storyResponse.json()
          setGeneratedStory(storyData)
          // Navigate to the new story view page instead of showing it here
          navigate(`/story/${result.id}`)
        } else {
          // Fallback: navigate to story view if fetch fails
          navigate(`/story/${result.id}`)
        }
      } else {
        throw new Error(result.error)
      }
    } catch (error) {
      console.error('Error generating story:', error)
      alert('Hikaye oluşturulamadı. Lütfen tekrar deneyin.')
    } finally {
      setLoading(false)
    }
  }

  if (!user) {
    return (
      <div className="create-story-container">
        <div className="auth-required">
          <h2 style={{ color: 'white' }}>Hikaye oluşturmak için lütfen giriş yapın</h2>
          <button onClick={() => navigate('/login')} className="auth-button">
            Giriş Yap
          </button>
        </div>
      </div>
    )
  }

  return (
    <>
      <div className="create-story-container">
        <div className="create-story-form">
          <h1>Hikayenizi Oluşturun</h1>

          {/* Text Input Section */}
          <section className="story-input-section">
            <div className="input-controls">
              <textarea
                value={storyText}
                onChange={(e) => setStoryText(e.target.value)}
                placeholder="Lütfen hikayenizi yazın veya mikrofonu kullanarak anlatın, biz de hikayenizi geliştirip tamamlayalım."
                className="story-textarea"
                rows="6"
              />
            </div>
            <button
              onClick={startVoiceRecording}
              className={`voice-button ${isListening ? 'listening' : ''}`}
              disabled={isListening}
            >
              {isListening ? '🎤 Dinleniyor...' : '🎤 Mikrofonu Kullan'}
            </button>
          </section>

          {/* Words to Learn Section */}
          <section className="words-section">
            <h2>Öğrenilecek Kelimeler</h2>
            {Object.entries(WORD_CATEGORIES).map(([category, words]) => (
              <div key={category} className="word-category">
                <h3>{CATEGORY_LABELS[category] || category}</h3>
                <div className="word-list">
                  {words.map(word => (
                    <button
                      key={word}
                      onClick={() => handleWordToggle(word)}
                      className={`word-button ${selectedWords.includes(word) ? 'selected' : ''}`}
                    >
                      {word}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </section>

          {/* Story Length Section */}
          <section className="length-section">
            <h2>Hikaye Uzunluğu</h2>
            <div className="length-options">
              {STORY_LENGTHS.map(length => (
                <label key={length.value} className="length-option">
                  <input
                    type="radio"
                    name="storyLength"
                    value={length.value}
                    checked={storyLength === length.value}
                    onChange={(e) => setStoryLength(e.target.value)}
                  />
                  <div className="length-info">
                    <span className="length-label">{length.label}</span>
                    <span className="length-description">{length.description}</span>
                  </div>
                </label>
              ))}
            </div>
          </section>

          {/* Characters Section */}
          <section className="characters-section">
            <h2>Karakterler</h2>
            <div className="character-list">
              {DEFAULT_CHARACTERS.map(character => (
                <button
                  key={character}
                  onClick={() => handleCharacterToggle(character)}
                  className={`character-button ${selectedCharacters.includes(character) ? 'selected' : ''}`}
                >
                  {character}
                </button>
              ))}
            </div>

            <div className="custom-character">
              <input
                type="text"
                value={customCharacter}
                onChange={e => setCustomCharacter(e.target.value)}
                placeholder="Özel karakter ekle..."
                className="custom-character-input"
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCustomCharacter();
                  }
                }}
              />
              <button
                type="button"
                onClick={addCustomCharacter}
                className="add-character-button"
                disabled={!customCharacter.trim() || selectedCharacters.includes(customCharacter.trim())}
              >
                Ekle
              </button>
            </div>
          </section>

          {/* Action Buttons */}
          <section className="action-buttons">
            <button
              onClick={() => generateStory(false)}
              disabled={loading}
              className="generate-button primary"
            >
              {loading ? (
                <span className="button-content">
                  <span className="spinner"></span>
                  Hikaye Oluşturuluyor...
                </span>
              ) : (
                'Hikaye Oluştur'
              )}
            </button>


          </section>

        </div>
      </div>

      {/* FlipBook Modal */}
      {showFlipBook && generatedStory && (
        <FlipBook
          story={generatedStory}
          onClose={() => {
            setShowFlipBook(false)
            navigate(`/story/${generatedStory.id}`)
          }}
        />
      )}
    </>
  )
}

export default CreateStory