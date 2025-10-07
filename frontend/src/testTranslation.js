import { processTurkishTextForTTS, convertTextToSpeech } from './translationProcessor.js';

// Test function
async function testTranslationAndTTS() {
  try {
    // Example Turkish text - using a simple test first
    const turkishText = "atasözü yaz";
    
    console.log('Original Turkish text:', turkishText);
    
    // Process the text
    const processedText = await processTurkishTextForTTS(turkishText);
    console.log('Processed English text:', processedText);
    
    // For testing purposes, we'll skip the actual TTS conversion
    // Uncomment the following lines if you want to test TTS as well
    /*
    // Convert to speech
    const audioUrl = await convertTextToSpeech(processedText);
    console.log('Audio URL:', audioUrl);
    
    // Play the audio
    if (audioUrl) {
      const audio = new Audio(audioUrl);
      audio.play();
    }
    */
  } catch (error) {
    console.error('Error in test:', error);
  }
}

// Also test with a more complex example like the one you showed
async function testComplexTranslation() {
  try {
    // Example complex Turkish text
    const turkishText = "Bahçenin en güneşli köşesinde, iki arkadaş yan yana yaşıyordu: kıvrak, parlak yeşil bir salatalık ve yuvarlak yanaklı, parlak kırmızı bir domates. Salatalık serinliğiyle övünürken, domates de tatlılığıyla gurur duyardı.";
    
    console.log('Complex Turkish text:', turkishText.substring(0, 100) + '...');
    
    // Process the text
    const processedText = await processTurkishTextForTTS(turkishText);
    console.log('Processed English text:', processedText.substring(0, 100) + '...');
  } catch (error) {
    console.error('Error in complex test:', error);
  }
}

// Run the tests
testTranslationAndTTS();
testComplexTranslation();