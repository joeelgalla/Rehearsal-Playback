import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';

const CACHE_DIR = path.join(process.cwd(), '.tts-cache');
const MAX_TEXT_LENGTH = 5000; // ElevenLabs limit

// Ensure cache directory exists
if (!fs.existsSync(CACHE_DIR)) {
  fs.mkdirSync(CACHE_DIR, { recursive: true });
}

// Generate cache key from voice ID and text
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
    // If a single sentence is too long, split it by words
    if (sentence.length > maxLength) {
      if (currentChunk) {
        chunks.push(currentChunk.trim());
        currentChunk = '';
      }
      // Split long sentence by words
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
  
  // Check if text is unreasonably long (over 50K characters - even chunking won't help)
  if (text.length > 50000) {
    return { valid: false, error: 'Text is too long (max 50,000 characters)' };
  }
  
  return { valid: true };
}

// Generate TTS audio using ElevenLabs
export async function generateTTS(voiceId: string, text: string): Promise<{ audio: Buffer; cached: boolean }> {
  // Validate inputs
  const validation = validateTTSRequest(voiceId, text);
  if (!validation.valid) {
    throw new Error(validation.error);
  }
  
  // Check cache first
  const cachedAudio = getCachedAudio(voiceId, text);
  if (cachedAudio) {
    return { audio: cachedAudio, cached: true };
  }
  
  const apiKey = process.env.ELEVENLABS_API_KEY;
  if (!apiKey) {
    throw new Error('ELEVENLABS_API_KEY is not configured');
  }
  
  // Handle long text by chunking
  const textChunks = chunkText(text);
  const audioBuffers: Buffer[] = [];
  
  for (const chunk of textChunks) {
    // Extra safety check - skip empty chunks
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
          voice_settings: {
            stability: 0.3,
            similarity_boost: 0.8,
            style: 0.7,
            use_speaker_boost: true,
          },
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
  
  // Combine audio buffers if multiple chunks
  const combinedAudio = audioBuffers.length === 1 
    ? audioBuffers[0] 
    : Buffer.concat(audioBuffers);
  
  // Save to cache
  saveToCache(voiceId, text, combinedAudio);
  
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
