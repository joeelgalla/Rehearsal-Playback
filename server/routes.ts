import type { Express } from "express";
import { createServer, type Server } from "http";
import { parseScript } from "./scriptParser";
import { generateTTS, getCacheStats } from "./ttsService";
import { ttsRequestSchema } from "@shared/schema";

// Cache the parsed script in memory
let cachedScript: ReturnType<typeof parseScript> | null = null;

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  
  // Get parsed script
  app.get('/api/script', (req, res) => {
    try {
      if (!cachedScript) {
        cachedScript = parseScript();
      }
      res.json(cachedScript);
    } catch (error) {
      console.error('Failed to parse script:', error);
      res.status(500).json({ 
        error: error instanceof Error ? error.message : 'Failed to parse script' 
      });
    }
  });
  
  // Generate TTS audio
  app.post('/api/tts', async (req, res) => {
    try {
      const parseResult = ttsRequestSchema.safeParse(req.body);
      
      if (!parseResult.success) {
        return res.status(400).json({ 
          error: 'Invalid request body',
          details: parseResult.error.issues 
        });
      }
      
      const { voiceId, text } = parseResult.data;
      
      if (!text.trim()) {
        return res.status(400).json({ error: 'Text cannot be empty' });
      }
      
      if (!voiceId.trim()) {
        return res.status(400).json({ error: 'Voice ID cannot be empty' });
      }
      
      const { audio, cached } = await generateTTS(voiceId, text);
      
      // Convert audio buffer to base64 data URL
      const base64Audio = audio.toString('base64');
      const audioUrl = `data:audio/mpeg;base64,${base64Audio}`;
      
      res.json({ audioUrl, cached });
    } catch (error) {
      console.error('TTS generation failed:', error);
      res.status(500).json({ 
        error: error instanceof Error ? error.message : 'TTS generation failed' 
      });
    }
  });
  
  // Get cache stats
  app.get('/api/cache-stats', (req, res) => {
    try {
      const stats = getCacheStats();
      res.json(stats);
    } catch (error) {
      res.status(500).json({ error: 'Failed to get cache stats' });
    }
  });
  
  // Refresh script cache
  app.post('/api/script/refresh', (req, res) => {
    try {
      cachedScript = parseScript();
      res.json({ success: true, eventCount: cachedScript.events.length });
    } catch (error) {
      res.status(500).json({ 
        error: error instanceof Error ? error.message : 'Failed to refresh script' 
      });
    }
  });

  return httpServer;
}
