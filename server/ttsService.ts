import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';

const CACHE_DIR = path.join(process.cwd(), '.tts-cache');
const MAX_TEXT_LENGTH = 5000; // ElevenLabs limit

// Emotion-to-voice-settings mapping
interface VoiceSettings {
  stability: number;
  similarity_boost: number;
  style: number;
  use_speaker_boost: boolean;
}

const DEFAULT_SETTINGS: VoiceSettings = {
  stability: 0.5,
  similarity_boost: 0.75,
  style: 0.5,
  use_speaker_boost: true,
};

const EMOTION_MAP: Record<string, VoiceSettings> = {
  // Intense emotions
  angry: { stability: 0.25, similarity_boost: 0.8, style: 0.95, use_speaker_boost: true },
  furious: { stability: 0.2, similarity_boost: 0.8, style: 1.0, use_speaker_boost: true },
  rage: { stability: 0.2, similarity_boost: 0.8, style: 1.0, use_speaker_boost: true },
  
  // Soft/quiet emotions
  whisper: { stability: 0.85, similarity_boost: 0.9, style: 0.1, use_speaker_boost: false },
  soft: { stability: 0.75, similarity_boost: 0.85, style: 0.2, use_speaker_boost: false },
  gentle: { stability: 0.7, similarity_boost: 0.85, style: 0.25, use_speaker_boost: false },
  quiet: { stability: 0.8, similarity_boost: 0.85, style: 0.15, use_speaker_boost: false },
  
  // Happy/excited emotions
  excited: { stability: 0.3, similarity_boost: 0.75, style: 0.9, use_speaker_boost: true },
  happy: { stability: 0.4, similarity_boost: 0.75, style: 0.8, use_speaker_boost: true },
  joyful: { stability: 0.35, similarity_boost: 0.75, style: 0.85, use_speaker_boost: true },
  enthusiastic: { stability: 0.3, similarity_boost: 0.75, style: 0.9, use_speaker_boost: true },
  
  // Sad emotions
  sad: { stability: 0.65, similarity_boost: 0.85, style: 0.4, use_speaker_boost: false },
  melancholy: { stability: 0.7, similarity_boost: 0.85, style: 0.35, use_speaker_boost: false },
  somber: { stability: 0.7, similarity_boost: 0.85, style: 0.3, use_speaker_boost: false },
  grieving: { stability: 0.75, similarity_boost: 0.9, style: 0.25, use_speaker_boost: false },
  
  // Fear/anxiety
  scared: { stability: 0.35, similarity_boost: 0.8, style: 0.7, use_speaker_boost: true },
  nervous: { stability: 0.4, similarity_boost: 0.8, style: 0.6, use_speaker_boost: true },
  anxious: { stability: 0.4, similarity_boost: 0.8, style: 0.55, use_speaker_boost: true },
  terrified: { stability: 0.25, similarity_boost: 0.8, style: 0.85, use_speaker_boost: true },
  
  // Sarcasm/dry
  sarcastic: { stability: 0.55, similarity_boost: 0.8, style: 0.6, use_speaker_boost: true },
  dry: { stability: 0.65, similarity_boost: 0.85, style: 0.4, use_speaker_boost: true },
  deadpan: { stability: 0.8, similarity_boost: 0.9, style: 0.2, use_speaker_boost: false },
  
  // Dramatic
  dramatic: { stability: 0.3, similarity_boost: 0.75, style: 0.9, use_speaker_boost: true },
  intense: { stability: 0.3, similarity_boost: 0.8, style: 0.85, use_speaker_boost: true },
  passionate: { stability: 0.35, similarity_boost: 0.75, style: 0.85, use_speaker_boost: true },
  
  // Calm/neutral
  calm: { stability: 0.7, similarity_boost: 0.8, style: 0.35, use_speaker_boost: false },
  neutral: { stability: 0.6, similarity_boost: 0.8, style: 0.4, use_speaker_boost: true },
  monotone: { stability: 0.9, similarity_boost: 0.9, style: 0.1, use_speaker_boost: false },
  
  // Commanding
  commanding: { stability: 0.45, similarity_boost: 0.8, style: 0.75, use_speaker_boost: true },
  authoritative: { stability: 0.5, similarity_boost: 0.8, style: 0.7, use_speaker_boost: true },
  stern: { stability: 0.55, similarity_boost: 0.85, style: 0.6, use_speaker_boost: true },
  
  // Playful
  playful: { stability: 0.4, similarity_boost: 0.75, style: 0.75, use_speaker_boost: true },
  teasing: { stability: 0.45, similarity_boost: 0.75, style: 0.7, use_speaker_boost: true },
  mischievous: { stability: 0.4, similarity_boost: 0.75, style: 0.75, use_speaker_boost: true },
  
  // Surprised
  surprised: { stability: 0.35, similarity_boost: 0.8, style: 0.8, use_speaker_boost: true },
  shocked: { stability: 0.3, similarity_boost: 0.8, style: 0.85, use_speaker_boost: true },
  
  // Tired/exhausted
  tired: { stability: 0.7, similarity_boost: 0.85, style: 0.3, use_speaker_boost: false },
  exhausted: { stability: 0.75, similarity_boost: 0.85, style: 0.25, use_speaker_boost: false },
  weary: { stability: 0.7, similarity_boost: 0.85, style: 0.3, use_speaker_boost: false },
  
  // Confident
  confident: { stability: 0.5, similarity_boost: 0.8, style: 0.65, use_speaker_boost: true },
  smug: { stability: 0.55, similarity_boost: 0.8, style: 0.6, use_speaker_boost: true },
  
  // Hurried
  rushed: { stability: 0.3, similarity_boost: 0.75, style: 0.8, use_speaker_boost: true },
  urgent: { stability: 0.35, similarity_boost: 0.8, style: 0.75, use_speaker_boost: true },
  panicked: { stability: 0.25, similarity_boost: 0.8, style: 0.9, use_speaker_boost: true },
};

// Parse emotion hint from text - returns emotion keyword and clean text
function parseEmotionHint(text: string): { emotion: string | null; cleanText: string; originalText: string } {
  const originalText = text;
  
  // Match (emotion) or [emotion] at the start of text
  const hintPattern = /^\s*[\(\[]([a-zA-Z\-]+)[\)\]]\s*/;
  const match = text.match(hintPattern);
  
  if (match) {
    const emotion = match[1].toLowerCase();
    const cleanText = text.replace(hintPattern, '').trim();
    return { emotion, cleanText, originalText };
  }
  
  return { emotion: null, cleanText: text, originalText };
}

// Get voice settings for an emotion
function getVoiceSettings(emotion: string | null): VoiceSettings {
  if (!emotion) return DEFAULT_SETTINGS;
  
  const settings = EMOTION_MAP[emotion];
  if (settings) {
    console.log(`Using emotion settings for: ${emotion}`);
    return settings;
  }
  
  console.log(`Unknown emotion "${emotion}", using default settings`);
  return DEFAULT_SETTINGS;
}

// Ensure cache directory exists
if (!fs.existsSync(CACHE_DIR)) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
}

// Generate cache key from voice ID and ORIGINAL text (with hint)
function getCacheKey(voiceId: string, text: string): string {
  const hash = crypto.createHash('md5').update(`${voiceId}:${text}`).digest('hex');
  return hash;
}

// Get cached audio path
function getCachePath(cacheKey: string): string {
  return path.join(CACHE_DIR, `${cacheKey}.mp3`);
}

// Check if audio is cached
export function isAudioCached(voiceId: string, text: string): boolean {
  const cacheKey = getCacheKey(voiceId, text);
  const cachePath = getCachePath(cacheKey);
  return fs.existsSync(cachePath);
}

// Get cached audio
export function getCachedAudio(voiceId: string, text: string): Buffer | null {
  const cacheKey = getCacheKey(voiceId, text);
  const cachePath = getCachePath(cacheKey);
  
  if (fs.existsSync(cachePath)) {
    return fs.readFileSync(cachePath);
  }
  return null;
}

// Save audio to cache
function saveToCache(voiceId: string, text: string, audio: Buffer): void {
  const cacheKey = getCacheKey(voiceId, text);
  const cachePath = getCachePath(cacheKey);
  fs.writeFileSync(cachePath, audio);
}

// Chunk text for long dialogues - ensures each chunk is under the limit
function chunkText(text: string, maxLength: number = MAX_TEXT_LENGTH): string[] {
  if (text.length <= maxLength) {
    return [text];
  }
  
  const chunks: string[] = [];
  const sentences = text.split(/(?<=[.!?])\s+/);
  let currentChunk = '';
  
  for (const sentence of sentences) {
    if (sentence.length > maxLength) {
      if (currentChunk) {
        chunks.push(currentChunk.trim());
        currentChunk = '';
      }
      const words = sentence.split(/\s+/);
      let wordChunk = '';
      for (const word of words) {
        if ((wordChunk + ' ' + word).length > maxLength) {
          if (wordChunk) {
            chunks.push(wordChunk.trim());
          }
          wordChunk = word;
        } else {
          wordChunk += (wordChunk ? ' ' : '') + word;
        }
      }
      if (wordChunk) {
        currentChunk = wordChunk;
      }
    } else if ((currentChunk + ' ' + sentence).length > maxLength) {
      if (currentChunk) {
        chunks.push(currentChunk.trim());
      }
      currentChunk = sentence;
    } else {
      currentChunk += (currentChunk ? ' ' : '') + sentence;
    }
  }
  
  if (currentChunk) {
    chunks.push(currentChunk.trim());
  }
  
  return chunks;
}

// Validate TTS request
export function validateTTSRequest(voiceId: string, text: string): { valid: boolean; error?: string } {
  if (!voiceId || voiceId.trim() === '') {
    return { valid: false, error: 'Voice ID is required' };
  }
  
  if (!text || text.trim() === '') {
    return { valid: false, error: 'Text is required' };
  }
  
  if (text.length > 50000) {
    return { valid: false, error: 'Text is too long (max 50,000 characters)' };
  }
  
  return { valid: true };
}

// Generate TTS audio using ElevenLabs with emotion-based settings
export async function generateTTS(voiceId: string, text: string): Promise<{ audio: Buffer; cached: boolean }> {
  // Validate inputs
  const validation = validateTTSRequest(voiceId, text);
  if (!validation.valid) {
    throw new Error(validation.error);
  }
  
  // Parse emotion hint from text
  const { emotion, cleanText, originalText } = parseEmotionHint(text);
  const voiceSettings = getVoiceSettings(emotion);
  
  // Check cache using ORIGINAL text (with hint) so different emotions are cached separately
  const cachedAudio = getCachedAudio(voiceId, originalText);
  if (cachedAudio) {
    return { audio: cachedAudio, cached: true };
  }
  
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    throw new Error('ELEVENLABS_API_KEY is not configured');
  }
  
  // Handle long text by chunking - use CLEAN text (without hint)
  const textChunks = chunkText(cleanText);
  const audioBuffers: Buffer[] = [];
  
  for (const chunk of textChunks) {
    if (!chunk.trim()) continue;
    
    const response = await fetch(
      `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
      {
        method: 'POST',
        headers: {
          'Accept': 'audio/mpeg',
          'Content-Type': 'application/json',
          'xi-api-key': apiKey,
        },
        body: JSON.stringify({
          text: chunk,
          model_id: 'eleven_turbo_v2_5',
          voice_settings: voiceSettings,
        }),
      }
    );
    
    if (!response.ok) {
      const errorText = await response.text();
      console.error('ElevenLabs API error:', response.status, errorText);
      throw new Error(`ElevenLabs API error: ${response.status} - ${errorText}`);
    }
    
    const arrayBuffer = await response.arrayBuffer();
    audioBuffers.push(Buffer.from(arrayBuffer));
  }
  
  if (audioBuffers.length === 0) {
    throw new Error('No audio generated');
  }
  
  const combinedAudio = audioBuffers.length === 1 
    ? audioBuffers[0] 
    : Buffer.concat(audioBuffers);
  
  // Save to cache using ORIGINAL text (with hint)
  saveToCache(voiceId, originalText, combinedAudio);
  
  return { audio: combinedAudio, cached: false };
}

// Get cache stats
export function getCacheStats(): { count: number; sizeBytes: number } {
  if (!fs.existsSync(CACHE_DIR)) {
    return { count: 0, sizeBytes: 0 };
  }
  
  const files = fs.readdirSync(CACHE_DIR);
  let totalSize = 0;
  
  for (const file of files) {
    const stats = fs.statSync(path.join(CACHE_DIR, file));
    totalSize += stats.size;
  }
  
  return { count: files.length, sizeBytes: totalSize };
}

// Export emotion map keys for frontend reference
export function getAvailableEmotions(): string[] {
  return Object.keys(EMOTION_MAP).sort();
}
