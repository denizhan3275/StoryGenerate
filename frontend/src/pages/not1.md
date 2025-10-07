import { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import FlipBook from '../components/FlipBook'
import './GeneratedStoryView.css'

import axios from 'axios'


function GeneratedStoryView() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [story, setStory] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [user, setUser] = useState(null)
  const [isSpeaking, setIsSpeaking] = useState(false)
  const [generatingAudio, setGeneratingAudio] = useState(false) // For audio generation status
  const [generatingImages, setGeneratingImages] = useState(false) // For image generation status
  const [showFlipBook, setShowFlipBook] = useState(false) // For flipbook view
  const [isPlayingAudio, setIsPlayingAudio] = useState(false) // For audio playback status
  const synthRef = useRef(window.speechSynthesis)
  const audioRef = useRef(null) // To keep track of the audio element

  useEffect(() => {
    // Get current user
    const getCurrentUser = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      setUser(user)
    }
    getCurrentUser()
  }, [])

  useEffect(() => {
    if (user && id) {
      fetchStory()
    }
  }, [user, id])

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

  const fetchStory = async () => {
    try {
      setLoading(true)

      const response = await fetch(`http://localhost:3001/api/stories/${id}`, {
        headers: {
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`
        }
      })

      if (response.ok) {
        const storyData = await response.json()
        console.log('Story data received:', storyData) // Debug log
        console.log('Story images in response:', storyData.story_images) // Debug log

        // Log each image URL for debugging
        if (storyData.story_images && Array.isArray(storyData.story_images)) {
          storyData.story_images.forEach((img, index) => {
            console.log(`Image ${index} URL:`, img.image_url);
            console.log(`Image ${index} URL length:`, img.image_url?.length);
          });
        }

        // Process images to get signed URLs
        const processedStory = await processStoryImages(storyData);
        setStory(processedStory)
      } else {
        const errorData = await response.json()
        setError(errorData.error || 'Failed to load story')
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
        alert('Story added to favorites!')
      } else {
        const errorData = await response.json()
        alert(errorData.error || 'Failed to add to favorites')
      }
    } catch (err) {
      console.error('Error adding to favorites:', err)
      alert('Failed to add to favorites')
    }
  }

  // Text-to-speech functionality
  const speak = (text) => {
    if (synthRef.current.speaking) {
      synthRef.current.cancel();
      setIsSpeaking(false);
      return;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'tr-TR';
    utterance.onend = () => setIsSpeaking(false);
    setIsSpeaking(true);
    synthRef.current.speak(utterance);
  };

  // Play audio from URL
  const playAudio = (audioUrl) => {
    // If audio is already playing, stop it
    if (isPlayingAudio && audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
      setIsPlayingAudio(false);
      return;
    }

    if (audioUrl) {
      const audio = new Audio(audioUrl);
      audioRef.current = audio; // Store reference to the audio element

      audio.play().catch(err => {
        console.error('Error playing audio:', err);
        alert('Failed to play audio');
        setIsPlayingAudio(false);
        audioRef.current = null;
      });

      // Set playing state to true
      setIsPlayingAudio(true);

      // When audio ends, reset the state
      audio.onended = () => {
        setIsPlayingAudio(false);
        audioRef.current = null;
      };

      // Handle pause event (in case user pauses manually)
      audio.onpause = () => {
        setIsPlayingAudio(false);
        audioRef.current = null;
      };
    } else {
      alert('No audio available for this story');
    }
  };

  // View story as book (flipbook)
  const viewAsBook = async () => {
    // Since we already have the story data, we can directly show the flipbook
    // In a real implementation, you might want to fetch complete data
    // For now, we'll use the existing story data
    setShowFlipBook(true);
  };

  // Download story as text file
  const handleDownload = () => {
    const element = document.createElement('a');
    const file = new Blob([story.content], { type: 'text/plain' });
    element.href = URL.createObjectURL(file);
    element.download = `${story.title.replace(/\s+/g, '_')}_hikaye.txt`;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  // Generate audio for the story
  const generateAudio = async () => {
    if (!story.content.trim()) {
      alert('No story content to convert to audio');
      return;
    }

    setGeneratingAudio(true);

    try {
      const response = await fetch('https://denizhan21387.app.n8n.cloud/webhook/1233ae13-35c3-4875-8399-1a4c476765f3', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          text: story.content
        })
      });

      if (response.ok) {
        const result = await response.json();
        console.log('n8n Audio Response:', result);

        // Handle array response format from n8n
        const audioData = Array.isArray(result) ? result[0] : result;

        if (audioData && audioData.audioUrl) {
          // Save audio URL to database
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
            });

            if (saveResponse.ok) {
              console.log('Audio URL saved to database successfully');
              // Refresh the story to show the new audio URL
              fetchStory();
              alert('Audio generated and saved successfully!');
            } else {
              console.warn('Failed to save audio URL to database');
              alert('Audio generated but failed to save to database');
            }
          } catch (saveError) {
            console.error('Error saving audio URL to database:', saveError);
            alert('Audio generated but failed to save to database');
          }
        } else {
          throw new Error('Audio URL not found in n8n response');
        }
      } else {
        throw new Error(`Failed to generate audio: ${response.status}`);
      }
    } catch (error) {
      console.error('Audio generation error:', error);
      alert(`Failed to generate audio: ${error.message}`);
    } finally {
      setGeneratingAudio(false);
    }
  };

  // --- Manuel ses üretimi için fonksiyonlar ---
  const translateToEnglish = async (turkishText) => {
    try {
      const aiPrompt = `Sen bir çevirmen misin. Aşağıdaki Türkçe metni İngilizceye çevir. 
Sadece çeviriyi JSON formatında ver, başka açıklama ekleme.

{
  "translated_text": "..."
}

Metin:
${turkishText}`;

      const response = await axios.post(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=AIzaSyDdFRjK1u5ynOigjDdgZF5GOLRtlVvu-EE`,
        {
          contents: [{ parts: [{ text: aiPrompt }] }],
          generationConfig: {
            temperature: 0.3,
            maxOutputTokens: 1024,
            topP: 0.9,
            topK: 40
          }
        },
        { headers: { 'Content-Type': 'application/json' } }
      )

      const generatedText = response.data.candidates[0].content.parts[0].text
      const jsonMatch = generatedText.match(/\{.*\}/s)
      if (jsonMatch) {
        return JSON.parse(jsonMatch[0]).translated_text
      }

      return null
    } catch (error) {
      console.error('Translation error:', error)
      return null
    }
  }

  // Manuel ses oluşturma (Gemini + Qwen TTS)
  const manuelSesEkle = async () => {
    try {
      if (!story?.content) {
        alert('Ses oluşturmak için hikaye bulunamadı.')
        return
      }

      setGeneratingAudio(true)
      alert('Metin İngilizceye çevriliyor...')

      // 1️⃣ Türkçe metni İngilizceye çevir
      const translated = await translateToEnglish(story.content)
      if (!translated) {
        alert('Çeviri başarısız.')
        setGeneratingAudio(false)
        return
      }

      // 2️⃣ İngilizce metni Qwen TTS’e gönder
      const postData = {
        data: [
          translated,
          'Dylan'
        ]
      }

      const postResponse = await axios.post(
        'https://qwen-qwen-tts-demo.hf.space/gradio_api/call/predict',
        postData,
        { headers: { 'Content-Type': 'application/json' } }
      )

      const eventId = postResponse.data.event_id
      if (!eventId) {
        throw new Error('event_id alınamadı')
      }

      // 3️⃣ TTS sonucu alın
      alert('Ses oluşturuluyor...')
      const getResponse = await axios.get(
        `https://qwen-qwen-tts-demo.hf.space/gradio_api/call/predict/${eventId}`
      )

      const match = getResponse.data.match(/data:\s*(\[[^\]]+\])/)
      if (!match) throw new Error('Ses dosyası verisi çözümlenemedi')

      const dataArr = JSON.parse(match[1])
      if (!dataArr.length || !dataArr[0].url) {
        throw new Error('Ses URL’si bulunamadı')
      }

      const audioUrl = dataArr[0].url
      console.log('✅ Audio URL:', audioUrl)

      // 4️⃣ Veritabanına kaydet
      const saveResponse = await fetch(`http://localhost:3001/api/stories/${id}/audio`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${(await supabase.auth.getSession()).data.session?.access_token}`
        },
        body: JSON.stringify({
          audio_url: audioUrl
        })
      })

      if (!saveResponse.ok) {
        throw new Error('Veritabanına ses kaydedilemedi')
      }

      alert('✅ Ses oluşturuldu ve kaydedildi!')
      await fetchStory()
    } catch (error) {
      console.error('Manuel ses ekleme hatası:', error)
      alert(`Ses oluşturma hatası: ${error.message}`)
    } finally {
      setGeneratingAudio(false)
    }
  }

  //manuel resım ekleme
  const manuelResimEkle = async () => { }


  // Generate images for the story
  const generateImages = async () => {
    if (!story.content.trim()) {
      alert('No story content to generate images for');
      return;
    }

    setGeneratingImages(true);

    try {
      // Call n8n webhook to generate images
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

      // Instead of just storing the images, let's immediately insert them into the story
      // and update the UI
      await insertImagesIntoStoryImmediately(imagesData.images);

    } catch (error) {
      console.error("Error generating images:", error);
      alert("Failed to generate images: " + error.message);
    } finally {
      setGeneratingImages(false);
    }
  };

  // Insert generated images into the story immediately and update UI
  const insertImagesIntoStoryImmediately = async (imageUrls) => {
    // Resimleri tabloya hazırlıyoruz
    const imagesToInsert = imageUrls.map((imageUrl, index) => ({
      story_id: id,
      image_url: imageUrl,
      alt_text: `Image for section ${index + 1}`,
      order_index: index
    }));

    // story_images tablosuna ekle
    const { data, error } = await supabase.from("story_images").insert(imagesToInsert);

    if (error) {
      console.error("Error inserting images:", error);
      throw new Error("Failed to insert images into database");
    }

    // stories tablosunda has_images = true yap
    const { error: updateError } = await supabase
      .from("stories")
      .update({ has_images: true })
      .eq("id", id);

    if (updateError) {
      console.error("Error updating story:", updateError);
      throw new Error("Failed to update story status");
    }

    // Story'yi tekrar çek (ekrana yansısın diye)
    await fetchStory();
  };

  // Function to get signed URL for Supabase storage images
  const getImageSignedUrl = async (imageUrl) => {
    try {
      // Check if this is a Supabase storage URL
      if (imageUrl.includes('supabase.co/storage')) {
        // Extract the file path from the URL
        const url = new URL(imageUrl);
        const fullPath = url.pathname;
        console.log('Full path:', fullPath);

        // Extract the file path after /object/, fixing duplicate story-images
        let filePathMatch = fullPath.match(/\/object\/(.+)$/);

        if (filePathMatch && filePathMatch[1]) {
          let filePath = filePathMatch[1];
          console.log('Original file path:', filePath);

          // Fix duplicate story-images in path (but keep file extensions as they are)
          filePath = filePath.replace(/story-images\/story-images\//g, 'story-images/');

          console.log('Fixed file path:', filePath);

          // Get signed URL from Supabase storage
          const { data: signedUrlData, error: signedUrlError } = await supabase
            .storage
            .from('story-images')
            .createSignedUrl(filePath, 3600); // URL valid for 1 hour

          if (signedUrlError) {
            console.error('Error getting signed URL:', signedUrlError);
            return imageUrl; // Return original URL if signed URL fails
          }

          console.log('Using signed URL:', signedUrlData.signedUrl);
          return signedUrlData.signedUrl;
        }
      }
      return imageUrl; // Return original URL if not a Supabase storage URL
    } catch (error) {
      console.error('Error processing image URL:', error);
      return imageUrl; // Return original URL if processing fails
    }
  };

  // Function to process story images with signed URLs
  const processStoryImages = async (storyData) => {
    if (storyData.story_images && Array.isArray(storyData.story_images)) {
      // Create a copy of the story data
      const processedStory = { ...storyData };

      // Process each image to get signed URLs
      processedStory.story_images = await Promise.all(
        storyData.story_images.map(async (image) => {
          if (image.image_url) {
            const signedUrl = await getImageSignedUrl(image.image_url);
            return {
              ...image,
              image_url: signedUrl
            };
          }
          return image;
        })
      );

      return processedStory;
    }
    return storyData;
  };

  // Görsel oluşturma butonu görünürlük koşulu
  const canGenerateImages = !story?.has_images;

  if (!user) {
    return (
      <div className="generated-story-container">
        <div className="auth-required">
          <h2>Hikayeyi görüntülemek için lütfen giriş yapın</h2>
          <button onClick={() => navigate('/login')} className="auth-button">
            Giriş Yap
          </button>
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
          <button onClick={() => navigate('/create-story')} className="back-button">
            Yeni Hikaye Oluştur
          </button>
        </div>
      </div>
    )
  }

  if (!story) {
    return (
      <div className="generated-story-container">
        <div className="no-story">
          <h2>Hikaye bulunamadı</h2>
          <button onClick={() => navigate('/create-story')} className="back-button">
            Yeni Hikaye Oluştur
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="generated-story-container">
      <div className="generated-story-display">
        <div style={{ justifyContent: "center" }}>
          <h2 style={{ textAlign: "center", width: "100%" }}>HİKAYE KİTABI</h2>
        </div>
        <div className="story-actions">
          <button onClick={addToFavorites} className="action-button favorite-button">
            ⭐ Favorilere Ekle
          </button>
          <button onClick={() => navigate(`/quiz/${id}`)} className="action-button quiz-button">
            📝 Quiz Başlat
          </button>
          <button onClick={() => speak(story.content)} className="action-button speak-button">
            {isSpeaking ? '🔇 Konuşmayı Durdur' : '🔊 türkçe dinle '}
          </button>
          <button onClick={handleDownload} className="action-button download-button">
            📥 Hikayeyi İndir
          </button>
          <button onClick={manuelSesEkle} className="action-button download-button">
            manuel ses ekleme
          </button>

          {!story.audio_url && (
            <button
              onClick={generateAudio}
              disabled={generatingAudio}
              className="action-button audio-button"
            >
              {generatingAudio ? '🎵 Ses oluşturuluyor...' : '🎵 ingilizce dinle'}
            </button>
          )}
          {story.audio_url && (
            <button
              onClick={() => playAudio(story.audio_url)}
              className={`action-button play-audio-button ${isPlayingAudio ? 'playing' : ''}`}
            >
              {isPlayingAudio ? '⏹️ Durdur' : '🔊 ingilizce dinle'}
            </button>
          )}
          {canGenerateImages && (
            <button
              onClick={generateImages}
              disabled={generatingImages}
              className="action-button images-button"
            >
              {generatingImages ? '🖼️ yükleniyor...' : '🖼️ hikayeye resim ekle'}
            </button>
          )}
          <button onClick={manuelResimEkle} className="action-button download-button">
            manuel resim ekleme
          </button>






        </div>
        <div className="story-content-sections">
          {splitStoryIntoSections(story.content).map((sectionContent, index) => {
            // Debug log for story images
            console.log('Story images:', story.story_images);

            // Improved image finding logic
            let sectionImage = null;
            if (story.story_images && Array.isArray(story.story_images)) {
              sectionImage = story.story_images.find(img => {
                // Handle both number and string comparisons for order_index
                const imgOrderIndex = typeof img.order_index === 'string'
                  ? parseInt(img.order_index, 10)
                  : img.order_index;
                return imgOrderIndex === index;
              });
            }

            const sectionNames = ['Beginning', 'Middle', 'End'];
            console.log(`Section ${index} image:`, sectionImage);

            return (
              <div className="story-section" key={index}>
                <div className="section-header">
                  <span className="section-number">sayfa {index + 1}</span>
                </div>
                <div className="content-container">
                  {sectionImage && sectionImage.image_url && (
                    <div className="section-image-top">
                      <img
                        src={sectionImage.image_url}
                        alt={sectionImage.alt_text || `${sectionNames[index]} hikayenin`}
                        onError={async e => {
                          console.error('Image failed to load:', e.target.src);

                          // Try to fix duplicate story-images path issue
                          const originalSrc = e.target.src;
                          let fixedSrc = originalSrc;

                          // Fix duplicate story-images in path (but keep file extensions as they are)
                          fixedSrc = fixedSrc.replace(/story-images\/story-images\//g, 'story-images/');

                          // If we fixed the URL, try loading it again
                          if (fixedSrc !== originalSrc) {
                            console.log('Trying fixed URL:', fixedSrc);
                            e.target.src = fixedSrc;
                          } else {
                            // Check if this is a Supabase storage URL that might need authentication
                            if (e.target.src.includes('supabase.co/storage')) {
                              try {
                                // Extract the file path from the URL
                                const url = new URL(e.target.src);
                                const fullPath = url.pathname;
                                // Extract the file path after /object/, fixing duplicates
                                const filePathMatch = fullPath.match(/\/object\/(.+)$/);

                                if (filePathMatch && filePathMatch[1]) {
                                  let filePath = filePathMatch[1];

                                  // Fix duplicate story-images in path (but keep file extensions as they are)
                                  filePath = filePath.replace(/story-images\/story-images\//g, 'story-images/');

                                  console.log('Getting signed URL for fixed path:', filePath);

                                  // Get signed URL from Supabase storage
                                  const { data: signedUrlData, error: signedUrlError } = await supabase
                                    .storage
                                    .from('story-images')
                                    .createSignedUrl(filePath, 3600); // URL valid for 1 hour

                                  if (signedUrlError) {
                                    console.error('Error getting signed URL:', signedUrlError);
                                  } else {
                                    console.log('Using signed URL:', signedUrlData.signedUrl);
                                    e.target.src = signedUrlData.signedUrl;
                                    return; // If signed URL works, we're done
                                  }
                                }
                              } catch (authError) {
                                console.error('Error processing signed URL:', authError);
                              }
                            }

                            // If URL couldn't be fixed, hide the image
                            console.log('Hiding image as URL could not be fixed');
                            e.target.style.display = 'none';
                          }
                        }}
                        onLoad={e => {
                          console.log('Image loaded successfully:', e.target.src);
                        }}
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
        {/* FlipBook Modal */}
        {showFlipBook && story && (
          <FlipBook
            story={story}
            onClose={() => setShowFlipBook(false)}
          />
        )}
      </div>
    </div>
  )
}

export default GeneratedStoryView