import React, { use, useState } from 'react';
import axios from 'axios';




async function translateToEnglish(turkishText) {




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
                contents: [{
                    parts: [{ text: aiPrompt }]
                }],
                generationConfig: {
                    temperature: 0.3,
                    maxOutputTokens: 1024,
                    topP: 0.9,
                    topK: 40
                }
            },
            {
                headers: {
                    'Content-Type': 'application/json'
                }
            }
        );

        console.log('Gemini API full response:', response);  // <-- Add this line

        const generatedText = response.data.candidates[0].content.parts[0].text;
        // Extract JSON from the response
        const jsonMatch = generatedText.match(/\{.*\}/s);
        if (jsonMatch) {
            return JSON.parse(jsonMatch[0]).translated_text;
        }

        return null;
    } catch (error) {
        console.error('Translation error:', error);
        return null;
    }
}



function ClearPage() {
    const [audioText, setAudioText] = useState('');
    const [storyText, setStoryText] = useState('');
    const [translatedText, setTranslatedText] = useState('');
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [imageBlobs, setImageBlobs] = useState([]); // <-- New state for image URLs

    async function handleAudioPost() {
        try {
            // First, translate Turkish text to English
            const translated = await translateToEnglish(audioText);
            if (!translated) {
                console.error('❌ Translation failed or returned empty.');
                return;
            }

            // Show translated text in modal
            setTranslatedText(translated);
            setIsModalOpen(true);

            const data = {
                data: [
                    translated, // Use translated English text here
                    "Dylan"
                ]
            };

            const response = await axios.post(
                'https://qwen-qwen-tts-demo.hf.space/gradio_api/call/predict',
                data,
                {
                    headers: {
                        'Content-Type': 'application/json'
                    }
                }
            );

            console.log('✅ Audio POST successful!');
            console.log('Status:', response.status);
            console.log('Response:', response.data);

            // Extract event_id and make GET request
            const eventId = response.data.event_id;
            if (eventId) {
                try {
                    const getResponse = await axios.get(
                        `https://qwen-qwen-tts-demo.hf.space/gradio_api/call/predict/${eventId}`
                    );
                    console.log('✅ GET request successful!');
                    console.log('GET Status:', getResponse.status);
                    console.log('GET Response:', getResponse.data);

                    // Extract URL from GET response
                    const match = getResponse.data.match(/data:\s*(\[[^\]]+\])/);
                    if (match) {
                        const dataArr = JSON.parse(match[1]);
                        if (dataArr.length > 0 && dataArr[0].url) {
                            const audioUrl = dataArr[0].url;
                            console.log('Audio URL:', audioUrl);
                        } else {
                            console.error('❌ URL not found in GET response data array');
                        }
                    } else {
                        console.error('❌ Could not parse data array from GET response');
                    }
                } catch (getError) {
                    console.error('❌ GET request failed:', getError.message);
                }
            } else {
                console.error('❌ event_id not found in POST response');
            }
        } catch (error) {
            console.error('❌ Audio POST failed:', error.message);
        }
    }

    // New function to handle Add Image button click
    function handleAddImageClick() {
        console.log('Story:', storyText);
    }

    // New function to send story to Gemini for splitting and prompts
    async function handleGeneratePrompts() {
        if (!storyText.trim()) {
            console.error('Story text is empty.');
            return;
        }

        const prompt = `
You are a creative assistant. Split the following story into 3 parts: Beginning, Middle, and End.
For each part, provide an English image prompt  in the format:

Bölüm 1 — Başlangıç

EN: [English prompt]


Bölüm 2 — Orta

EN: [English prompt]


Bölüm 3 — Son

EN: [English prompt]


Story:
${storyText}
`;

        try {
            const response = await axios.post(
                `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=AIzaSyDdFRjK1u5ynOigjDdgZF5GOLRtlVvu-EE`,
                {
                    contents: [{
                        parts: [{ text: prompt }]
                    }],
                    generationConfig: {
                        temperature: 0.7,
                        maxOutputTokens: 1024,
                        topP: 0.9,
                        topK: 40
                    }
                },
                {
                    headers: {
                        'Content-Type': 'application/json'
                    }
                }
            );

            const generatedText = response.data.candidates[0].content.parts[0].text;
            console.log('Generated Image Prompts:\n', generatedText);

            const enPromptRegex = /^EN:\s*(.+)$/gm;
            let match;
            const prompts = [];
            while ((match = enPromptRegex.exec(generatedText)) !== null) {
                prompts.push(match[1].trim());
            }

            const blobs = [];
            for (const promptText of prompts) {
                const encodedPrompt = encodeURIComponent(promptText);
                const url = `https://image.pollinations.ai/prompt/${encodedPrompt}`;
                try {
                    const fetchResponse = await fetch(url);
                    const contentType = fetchResponse.headers.get('content-type');
                    if (contentType && contentType.startsWith('image/')) {
                        const blob = await fetchResponse.blob();
                        const objectUrl = URL.createObjectURL(blob);
                        blobs.push(objectUrl);
                        console.log(`Fetched image for prompt "${promptText}"`);
                    } else {
                        console.error(`Response for prompt "${promptText}" is not an image.`);
                    }
                } catch (error) {
                    console.error(`Error fetching image for prompt "${promptText}":`, error);
                }
            }
            setImageBlobs(blobs);
        } catch (error) {
            console.error('Error generating image prompts:', error);
        }
    }

    return (
        <div style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            minHeight: '100vh',
            backgroundColor: '#fff'
        }}>
            <h1 style={{
                fontSize: 30,
                fontWeight: 'bold',
                marginBottom: 20,
                color: '#000'
            }}>Clear Page</h1>
            <input
                type="text"
                placeholder="Enter text for audio"
                value={audioText}
                onChange={e => setAudioText(e.target.value)}
                style={{ margin: '10px', padding: '10px', fontSize: '16px', width: '300px' }}
            />
            {/* New input for story */}
            <input
                type="text"
                placeholder="Bu alana hikaye yazılacaktır"
                value={storyText}
                onChange={e => setStoryText(e.target.value)}
                style={{ margin: '10px', padding: '10px', fontSize: '16px', width: '300px' }}
            />
            <button
                style={{ margin: '10px', padding: '10px 20px', fontSize: '16px' }}
                onClick={handleAddImageClick}
            >
                Add Image
            </button>
            <button
                style={{ margin: '10px', padding: '10px 20px', fontSize: '16px' }}
                onClick={handleGeneratePrompts} // <-- New button handler
            >
                Generate Image Prompts
            </button>
            <button
                style={{ margin: '10px', padding: '10px 20px', fontSize: '16px' }}
                onClick={handleAudioPost}
            >
                Add Audio
            </button>

            {/* Modal */}
            {isModalOpen && (
                <div style={{
                    position: 'fixed',
                    top: 0, left: 0, right: 0, bottom: 0,
                    backgroundColor: 'rgba(0,0,0,0.5)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    zIndex: 1000
                }}>
                    <div style={{
                        backgroundColor: '#fff',
                        padding: 20,
                        borderRadius: 8,
                        maxWidth: '80%',
                        boxShadow: '0 2px 10px rgba(0,0,0,0.3)'
                    }}>
                        <h2>Translated Text</h2>
                        <p>{translatedText}</p>
                        <button onClick={() => setIsModalOpen(false)} style={{ marginTop: 10 }}>
                            Close
                        </button>
                    </div>
                </div>
            )}
            {/* Display fetched images */}
            <div style={{ display: 'flex', gap: 20, marginTop: 20, flexWrap: 'wrap', justifyContent: 'center' }}>
                {imageBlobs.map((src, index) => (
                    <img key={index} src={src} alt={`Generated prompt ${index + 1}`} style={{ maxWidth: 300, borderRadius: 8, boxShadow: '0 2px 8px rgba(0,0,0,0.2)' }} />
                ))}
            </div>
        </div>
    );
}

export default ClearPage;
