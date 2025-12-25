# Musical Script Rehearsal Playback App

A web application for rehearsing musical scripts with text-to-speech playback using ElevenLabs.

## Features

- **Script Parsing**: Automatically parses Markdown scripts with acts, scenes, songs, dialogue, and stage directions
- **TTS Playback**: Uses ElevenLabs to generate speech for dialogue lines
- **Smart Voice Mapping**: Maps characters to voice IDs via `cast.json`
- **Song Handling**: Displays song lyrics but skips TTS for sung portions
- **Playback Controls**: Play, Pause, Stop, and "Play from here" on any line
- **Audio Caching**: Caches generated audio to avoid redundant API calls
- **Visual Feedback**: Highlights currently playing line with smooth scrolling

## Setup

### Required Files

1. **script.md** - Your musical script in Markdown format (place in project root)
2. **cast.json** - Character to voice ID mapping (place in project root)

### Environment Variables

Set these in Replit Secrets:

- `ELEVENLABS_API_KEY` - Your ElevenLabs API key
- `DEFAULT_VOICE_ID` - Fallback voice ID for unmapped characters

### Script Format

The parser expects:

```markdown
# ACT I: SCENE 1

*Stage directions in italics*

CharacterName: Dialogue text here.

### SONG: Song Title

[Singer]
Song lyrics here (will be displayed but not spoken)

***END OF SCENE***
```

### Cast.json Format

```json
{
  "Character Name": "elevenlabs-voice-id",
  "Another Character": "another-voice-id"
}
```

## Running the App

The app runs automatically with `npm run dev`. Access it at the provided URL.

## Usage

1. Click **Play** to start from the beginning
2. Click any dialogue line to **play from that point**
3. Use **Pause** to temporarily stop playback
4. Use **Stop** to reset playback completely

## Technical Notes

- Long dialogue is automatically chunked for ElevenLabs API limits
- Audio is cached in `.tts-cache/` directory
- Character name matching is forgiving (case-insensitive, partial matches)
- Song sections are visually distinguished and TTS is skipped
