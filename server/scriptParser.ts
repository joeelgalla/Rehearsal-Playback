import * as fs from 'fs';
import * as path from 'path';
import type { ScriptEvent, ParsedScript, CastMapping } from '@shared/schema';

// Load cast mapping
function loadCastMapping(): CastMapping {
  try {
    const castPath = path.join(process.cwd(), 'cast.json');
    const castData = fs.readFileSync(castPath, 'utf-8');
    return JSON.parse(castData);
  } catch (error) {
    console.error('Failed to load cast.json:', error);
    return {};
  }
}

// Find voice ID for a character with forgiving matching
function findVoiceId(speaker: string, castMapping: CastMapping): string | undefined {
  const normalizedSpeaker = speaker.trim().toLowerCase();
  
  // Direct match (case-insensitive)
  for (const [name, voiceId] of Object.entries(castMapping)) {
    if (name.trim().toLowerCase() === normalizedSpeaker) {
      return voiceId;
    }
  }
  
  // Partial match - if speaker name is contained in cast name or vice versa
  for (const [name, voiceId] of Object.entries(castMapping)) {
    const normalizedName = name.trim().toLowerCase();
    if (normalizedName.includes(normalizedSpeaker) || normalizedSpeaker.includes(normalizedName)) {
      return voiceId;
    }
  }
  
  // Try matching first word (e.g., "Teddy" matches "Teddy (MS1)")
  const speakerFirstWord = normalizedSpeaker.split(/[\s(]/)[0];
  for (const [name, voiceId] of Object.entries(castMapping)) {
    const nameFirstWord = name.trim().toLowerCase().split(/[\s(]/)[0];
    if (nameFirstWord === speakerFirstWord) {
      return voiceId;
    }
  }
  
  return undefined;
}

// Check if a line looks like a song header (various formats)
function isSongHeader(line: string): boolean {
  const trimmed = line.trim();
  // Match: ### SONG:, ## SONG:, # SONG:, **SONG:**, SONG: at start
  return /^#+\s*SONG:/i.test(trimmed) || 
         /^\*\*SONG:/i.test(trimmed) ||
         /^SONG:/i.test(trimmed);
}

// Extract song title from header
function extractSongTitle(line: string): string {
  const trimmed = line.trim();
  // Remove markdown headers and bold markers
  let title = trimmed.replace(/^#+\s*/, '').replace(/^\*\*/, '').replace(/\*\*$/, '');
  // Remove SONG: prefix
  title = title.replace(/^SONG:\s*/i, '').trim();
  return title;
}

// Narrator voice ID for non-dialogue elements (acts, scenes, songs, stage directions)
const NARRATOR_VOICE_ID = 'qxePw1S1QmBgjlU3GIy5';

export function parseScript(): ParsedScript {
  const scriptPath = path.join(process.cwd(), 'script.md');
  const scriptContent = fs.readFileSync(scriptPath, 'utf-8');
  const castMapping = loadCastMapping();
  const defaultVoiceId = process.env.DEFAULT_VOICE_ID || '';
  
  const lines = scriptContent.split('\n');
  const events: ScriptEvent[] = [];
  let eventId = 0;
  let isInSong = false;
  let currentSpeaker: string | null = null;
  let title = 'Script';
  
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmedLine = line.trim();
    
    // Skip empty lines
    if (!trimmedLine) {
      currentSpeaker = null;
      continue;
    }
    
    // Check for title (first # heading that looks like a title)
    if (trimmedLine.startsWith('# ') && !trimmedLine.toLowerCase().includes('act')) {
      const possibleTitle = trimmedLine.slice(2).trim();
      if (!possibleTitle.toLowerCase().startsWith('characters') && events.length === 0) {
        title = possibleTitle;
        continue;
      }
    }
    
    // Skip tables and character lists
    if (trimmedLine.startsWith('|') || trimmedLine.startsWith('---')) {
      continue;
    }
    
    // Check for Song header (various formats) - BEFORE other heading checks
    if (isSongHeader(trimmedLine)) {
      isInSong = true;
      currentSpeaker = null;
      const songTitle = extractSongTitle(trimmedLine);
      events.push({
        id: `event-${eventId++}`,
        type: 'song_header',
        content: `SONG: ${songTitle}`,
        speaker: 'Narrator',
        voiceId: NARRATOR_VOICE_ID,
        isInSong: true,
        canSpeak: true,
      });
      continue;
    }
    
    // Check for Act heading (# ACT)
    if (/^#\s+ACT\s+/i.test(trimmedLine)) {
      isInSong = false;
      currentSpeaker = null;
      const actContent = trimmedLine.replace(/^#+\s*/, '').trim();
      events.push({
        id: `event-${eventId++}`,
        type: 'act',
        content: actContent,
        speaker: 'Narrator',
        voiceId: NARRATOR_VOICE_ID,
        isInSong: false,
        canSpeak: true,
      });
      continue;
    }
    
    // Check for Scene heading (## ... SCENE)
    if (/^##\s+.*SCENE/i.test(trimmedLine) || /^#\s+ACT\s+\w+:\s+SCENE/i.test(trimmedLine)) {
      isInSong = false;
      currentSpeaker = null;
      const sceneContent = trimmedLine.replace(/^#+\s*/, '').trim();
      events.push({
        id: `event-${eventId++}`,
        type: 'scene',
        content: sceneContent,
        speaker: 'Narrator',
        voiceId: NARRATOR_VOICE_ID,
        isInSong: false,
        canSpeak: true,
      });
      continue;
    }
    
    // Check for end of song markers
    // End song on: new act/scene, END OF SCENE, or stage direction after song content
    if (isInSong) {
      // End on new act or scene heading
      if (/^#\s+ACT/i.test(trimmedLine) || /^##\s+.*SCENE/i.test(trimmedLine)) {
        isInSong = false;
      }
      // End on END OF SCENE marker
      if (/\*+END\s+OF\s+SCENE\*+/i.test(trimmedLine) || trimmedLine === '***END OF SCENE***') {
        isInSong = false;
        currentSpeaker = null;
        continue;
      }
      // End on stage direction that looks like transition (after the song)
      if (trimmedLine.startsWith('*') && trimmedLine.endsWith('*') && 
          (trimmedLine.toLowerCase().includes('exit') || 
           trimmedLine.toLowerCase().includes('enter') ||
           trimmedLine.toLowerCase().includes('standing') ||
           trimmedLine.toLowerCase().includes('walking'))) {
        isInSong = false;
      }
    }
    
    // Check for END OF SCENE marker (outside song check too)
    if (/\*+END\s+OF\s+SCENE\*+/i.test(trimmedLine) || trimmedLine === '***END OF SCENE***') {
      isInSong = false;
      currentSpeaker = null;
      continue;
    }
    
    // Check for stage direction (italicized with *)
    if (trimmedLine.startsWith('*') && trimmedLine.endsWith('*') && !trimmedLine.startsWith('**')) {
      currentSpeaker = null;
      const directionContent = trimmedLine.slice(1, -1).trim();
      if (directionContent) {
        // Stage directions end song sections when they indicate scene transitions
        if (isInSong && (directionContent.toLowerCase().includes('exit') ||
                         directionContent.toLowerCase().includes('standing') ||
                         directionContent.toLowerCase().includes('sitting'))) {
          isInSong = false;
        }
        events.push({
          id: `event-${eventId++}`,
          type: 'stage_direction',
          content: directionContent,
          speaker: 'Narrator',
          voiceId: NARRATOR_VOICE_ID,
          isInSong,
          canSpeak: true,
        });
      }
      continue;
    }
    
    // Check for song lyrics with [Speaker] format (just the speaker name on a line)
    const songSpeakerMatch = trimmedLine.match(/^\[([^\]]+)\]$/);
    if (songSpeakerMatch) {
      // This indicates we're in a song section with bracketed speakers
      if (!isInSong) {
        // If we see [Speaker] format but weren't in song, we're now in a song
        isInSong = true;
      }
      currentSpeaker = songSpeakerMatch[1].trim();
      continue;
    }
    
    // Check for dialogue/lyric with bracketed speaker at start: [Speaker] lyrics here
    const bracketedDialogueMatch = trimmedLine.match(/^\[([^\]]+)\]\s*(.+)$/);
    if (bracketedDialogueMatch && isInSong) {
      const speaker = bracketedDialogueMatch[1].trim();
      const text = bracketedDialogueMatch[2].trim();
      const voiceId = findVoiceId(speaker, castMapping) || defaultVoiceId;
      events.push({
        id: `event-${eventId++}`,
        type: 'song_lyric',
        content: text,
        speaker,
        voiceId,
        isInSong: true,
        canSpeak: false,
      });
      continue;
    }
    
    // Check for dialogue (CharacterName: text)
    const dialogueMatch = trimmedLine.match(/^([^:\[\]]+):\s*(.+)$/);
    
    if (dialogueMatch) {
      const speaker = dialogueMatch[1].trim();
      const text = dialogueMatch[2].trim();
      
      // Skip if it looks like a URL or timestamp
      if (speaker.includes('http') || /^\d+$/.test(speaker)) {
        continue;
      }
      
      currentSpeaker = speaker;
      const voiceId = findVoiceId(speaker, castMapping) || defaultVoiceId;
      
      if (isInSong) {
        events.push({
          id: `event-${eventId++}`,
          type: 'song_lyric',
          content: text,
          speaker,
          voiceId,
          isInSong: true,
          canSpeak: false, // Never speak song lyrics
        });
      } else {
        events.push({
          id: `event-${eventId++}`,
          type: 'dialogue',
          content: text,
          speaker,
          voiceId,
          isInSong: false,
          canSpeak: true,
        });
      }
      continue;
    }
    
    // If we're in a song and there's a current speaker from [Speaker] line, treat as lyric
    if (isInSong && currentSpeaker && !trimmedLine.startsWith('#') && !trimmedLine.startsWith('[')) {
      const voiceId = findVoiceId(currentSpeaker, castMapping) || defaultVoiceId;
      events.push({
        id: `event-${eventId++}`,
        type: 'song_lyric',
        content: trimmedLine,
        speaker: currentSpeaker,
        voiceId,
        isInSong: true,
        canSpeak: false,
      });
      continue;
    }
    
    // Continuation of dialogue (no new speaker, not a heading)
    if (currentSpeaker && !trimmedLine.startsWith('#') && !trimmedLine.startsWith('*') && !isInSong) {
      const voiceId = findVoiceId(currentSpeaker, castMapping) || defaultVoiceId;
      events.push({
        id: `event-${eventId++}`,
        type: 'dialogue',
        content: trimmedLine,
        speaker: currentSpeaker,
        voiceId,
        isInSong: false,
        canSpeak: true,
      });
    }
  }
  
  return {
    title,
    events,
  };
}
