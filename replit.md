# Musical Script Rehearsal Playback App

## Overview
A web application for rehearsing musical scripts with ElevenLabs text-to-speech playback. The app parses Markdown scripts and allows users to play back dialogue with character-specific voices.

## Architecture

### Frontend (React + Vite)
- **client/src/pages/home.tsx** - Main page with script display and playback controls
- **client/src/App.tsx** - App router setup

### Backend (Express)
- **server/routes.ts** - API endpoints for script and TTS
- **server/scriptParser.ts** - Markdown script parser
- **server/ttsService.ts** - ElevenLabs TTS integration with caching

### Shared
- **shared/schema.ts** - TypeScript types for script events and TTS

## Key Files
- **script.md** - The musical script in Markdown format
- **cast.json** - Character name to ElevenLabs voice ID mapping
- **.tts-cache/** - Cached TTS audio files

## API Endpoints
- `GET /api/script` - Returns parsed script with all events
- `POST /api/tts` - Generates TTS audio `{ voiceId, text }` → `{ audioUrl, cached }`
- `GET /api/cache-stats` - Returns TTS cache statistics
- `POST /api/script/refresh` - Re-parses the script file

## Environment Variables
- `ELEVENLABS_API_KEY` - ElevenLabs API key for TTS
- `DEFAULT_VOICE_ID` - Fallback voice ID for unmapped characters

## Running
The app runs with `npm run dev` which starts both frontend and backend on port 5000.
