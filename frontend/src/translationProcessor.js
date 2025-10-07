/**
 * Processes Turkish text for TTS conversion
 * @param {string} turkishText - The Turkish text to process
 * @returns {Promise<string>} - The processed English translation
 */
export async function processTurkishTextForTTS(turkishText) {
  try {
    // Step 1: Translate Turkish to English using Gemini
    const translatedText = await translateToEnglish(turkishText);
    
    // Step 2: Format according to specifications
    const formattedText = formatForTTS(translatedText);
    
    return formattedText;
  } catch (error) {
    console.error('Error processing Turkish text:', error);
    throw error;
  }
}

/**
 * Translates Turkish text to English using Gemini API
 * @param {string} turkishText - The Turkish text to translate
 * @returns {Promise<string>} - The English translation
 */
async function translateToEnglish(turkishText) {
  const aiPrompt = `1. görevin: Kullanıcının yazdığı her Türkçe metni İngilizce'ye çevirmek. 

Başka hiçbir şey yapma, açıklama ekleme. 

Sadece çeviriyi üret.

2.görevin Yanıtın JSON formatında geçerli olmalı. Şu kurallara uy:

1. Tüm satır sonlarını tek boşluk (" ") ile değiştir
2. Paragraf araları ve satır kırılmalarını kaldır  
3. Metin içindeki tüm çift tırnakları (") tek tırnak (') ile değiştir
4. Metni tek satır halinde, hiç satır kırılması olmadan döndür

ÖNEMLİ FORMAT KURALLARI:
1. TÜM hikayeyi TEK BİR SATIR olarak yaz - hiç satır kırılması olmasın
2. TÜM diyalog tirelerini (-) 'tırnaklı metin' formatına çevir
3. Tüm diyaloglarda TEK TIRNAK (') kullan, ÇİFT TIRNAK (") KULLANMA
4. TÜM \\n karakterlerini kaldır - her şeyi sürekli yaz
5. Cümleler arasında sadece tek boşluk bırak

Örnek:
YANLIŞ: "- Merhaba, dedi.\\n\\nGüneş parlıyordu."
DOĞRU: "'Merhaba,' dedi. Güneş parlıyordu."

Çıktın, hiçbir değişiklik yapmadan doğrudan JSON'a yapıştırılabilir olmalı.

IMPORTANT: Use only standard ASCII characters. Replace:
- ı → i
- ş → s  
- ğ → g
- ü → u
- ö → o
- ç → c

Also, avoid any special Unicode characters or symbols.

Gönderilen text:
{"text":"${turkishText}"}`;

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=AIzaSyDdFRjK1u5ynOigjDdgZF5GOLRtlVvu-EE`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: aiPrompt }] }],
        generationConfig: { 
          temperature: 0.3, 
          maxOutputTokens: 2048, 
          topP: 0.9, 
          topK: 40 
        }
      })
    }
  );

  const data = await response.json();
  const generatedText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  console.log('📤 Gemini ham çıktısı:', generatedText);
  
  // Handle the specific format you showed - extract from nested JSON structure
  if (generatedText.includes('```json')) {
    try {
      // Extract JSON from code block
      const jsonMatch = generatedText.match(/```json\s*([\s\S]*?)\s*```/);
      if (jsonMatch && jsonMatch[1]) {
        const parsedResponse = JSON.parse(jsonMatch[1]);
        // Extract the text field from translation object
        if (typeof parsedResponse.translation === 'string') {
          // Handle the nested text structure
          const textMatch = parsedResponse.translation.match(/'text':'([^']*)'/);
          if (textMatch && textMatch[1]) {
            console.log('✅ Extracted text from nested JSON:', textMatch[1].substring(0, 100) + '...');
            return textMatch[1];
          }
        }
      }
    } catch (parseError) {
      console.warn('Failed to parse nested JSON format:', parseError);
    }
  }
  
  // Handle direct text response (not JSON)
  if (!generatedText.includes('{')) {
    return generatedText.trim();
  }
  
  // Extract JSON from response
  const jsonMatch = generatedText.match(/\{[\s\S]*\}/s);
  if (jsonMatch) {
    try {
      const parsed = JSON.parse(jsonMatch[0]);
      return parsed.translated_text || parsed.text || generatedText;
    } catch (parseError) {
      console.warn('JSON parsing failed, returning raw text');
      return generatedText.trim();
    }
  }
  
  return generatedText.trim();
}

/**
 * Formats text according to TTS requirements
 * @param {string} text - The text to format
 * @returns {string} - The formatted text
 */
function formatForTTS(text) {
  // Replace Turkish characters with ASCII equivalents
  let formattedText = text
    .replace(/ı/g, 'i')
    .replace(/ş/g, 's')
    .replace(/ğ/g, 'g')
    .replace(/ü/g, 'u')
    .replace(/ö/g, 'o')
    .replace(/ç/g, 'c')
    .replace(/İ/g, 'I')
    .replace(/Ş/g, 'S')
    .replace(/Ğ/g, 'G')
    .replace(/Ü/g, 'U')
    .replace(/Ö/g, 'O')
    .replace(/Ç/g, 'C');
  
  // Replace newlines with spaces
  formattedText = formattedText.replace(/\n/g, ' ');
  
  // Replace double quotes with single quotes
  formattedText = formattedText.replace(/"/g, "'");
  
  // Convert dialogue dashes to quoted format
  formattedText = formattedText.replace(/- ([^"\n]+)/g, "'$1'");
  
  // Ensure single line (remove any remaining line breaks)
  formattedText = formattedText.replace(/\r?\n|\r/g, ' ');
  
  // Normalize whitespace
  formattedText = formattedText.replace(/\s+/g, ' ').trim();
  
  return formattedText;
}

/**
 * Sends text to Qwen TTS API and returns audio URL
 * @param {string} englishText - The English text to convert to speech
 * @returns {Promise<string>} - The audio URL
 */
export async function convertTextToSpeech(englishText) {
  try {
    // Send to Qwen TTS API
    const postResponse = await fetch(
      'https://qwen-qwen-tts-demo.hf.space/gradio_api/call/predict',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          data: [englishText, 'Dylan']
        })
      }
    );
    
    const postData = await postResponse.json();
    const eventId = postData.event_id;
    
    if (!eventId) {
      throw new Error('Failed to get event ID from Qwen TTS API');
    }
    
    console.log('📡 Event ID:', eventId);
    
    // Poll for result
    let retries = 25;
    const retryDelay = 1500;
    
    for (let i = 0; i < retries; i++) {
      try {
        const getResponse = await fetch(
          `https://qwen-qwen-tts-demo.hf.space/gradio_api/call/predict/${eventId}`,
          { method: 'GET' }
        );
        
        const responseText = await getResponse.text();
        console.log('📥 Qwen Response:', responseText.substring(0, 200) + '...');
        
        // Check if response contains completion event
        if (responseText.includes('event: complete')) {
          // Extract JSON data from the response
          const dataMatch = responseText.match(/data: (\[[\s\S]*\])/);
          if (dataMatch) {
            const data = JSON.parse(dataMatch[1]);
            if (data[0]?.url) {
              return data[0].url;
            }
          }
        }
        
        // Check for direct JSON response
        if (responseText.startsWith('[') || responseText.startsWith('{')) {
          try {
            const data = JSON.parse(responseText);
            if (Array.isArray(data) && data[0]?.url) {
              return data[0].url;
            }
            if (data?.url) {
              return data.url;
            }
          } catch (parseError) {
            // Continue to next retry
          }
        }
      } catch (error) {
        console.warn(`⚠️ Polling attempt ${i + 1} failed:`, error.message);
      }
      
      // Wait before next retry
      await new Promise(resolve => setTimeout(resolve, retryDelay));
    }
    
    throw new Error('Failed to get audio URL from Qwen TTS API after ' + retries + ' attempts');
  } catch (error) {
    console.error('Error converting text to speech:', error);
    throw error;
  }
}