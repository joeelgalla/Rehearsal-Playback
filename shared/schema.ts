import { z } from "zod";

// Script event types
export type ScriptEventType = 
  | 'act'
  | 'scene'
  | 'song_header'
  | 'song_lyric'
  | 'stage_direction'
  | 'dialogue';

// Base script event
export interface ScriptEvent {
  id: string;
  type: ScriptEventType;
  content: string;
  speaker?: string;
  voiceId?: string;
  isInSong: boolean;
  canSpeak: boolean; // true only for dialogue outside songs
}

// Parsed script structure
export interface ParsedScript {
  title: string;
  events: ScriptEvent[];
}

// TTS request/response
export const ttsRequestSchema = z.object({
  voiceId: z.string(),
  text: z.string(),
});

export type TTSRequest = z.infer<typeof ttsRequestSchema>;

export interface TTSResponse {
  audioUrl: string;
  cached: boolean;
}

// Playback state
export type PlaybackStatus = 'stopped' | 'playing' | 'paused';

export interface PlaybackState {
  status: PlaybackStatus;
  currentEventIndex: number;
  isLoading: boolean;
  error: string | null;
}

// Cast mapping
export interface CastMapping {
  [characterName: string]: string; // character name -> voice ID
}
