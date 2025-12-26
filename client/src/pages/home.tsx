import { useState, useRef, useEffect, useCallback } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { 
  Play, 
  Pause, 
  Square, 
  Volume2, 
  Music, 
  MessageSquare,
  Theater,
  Clapperboard,
  Loader2,
  AlertCircle,
  Pencil,
  X,
  Check
} from "lucide-react";
import { Input } from "@/components/ui/input";
import type { ParsedScript, ScriptEvent, PlaybackStatus } from "@shared/schema";

export default function Home() {
  const { toast } = useToast();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const eventRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  
  const [playbackStatus, setPlaybackStatus] = useState<PlaybackStatus>('stopped');
  const [currentEventIndex, setCurrentEventIndex] = useState(-1);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [deliveryHints, setDeliveryHints] = useState<Record<string, string>>({});
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');

  const { data: script, isLoading, error } = useQuery<ParsedScript>({
    queryKey: ['/api/script'],
  });

  const scrollToEvent = useCallback((eventId: string) => {
    const element = eventRefs.current.get(eventId);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, []);

  const findNextSpeakableIndex = useCallback((startIndex: number): number => {
    if (!script) return -1;
    for (let i = startIndex; i < script.events.length; i++) {
      if (script.events[i].canSpeak) {
        return i;
      }
    }
    return -1;
  }, [script]);

  const startEditing = useCallback((eventId: string) => {
    setEditingEventId(eventId);
    setEditValue(deliveryHints[eventId] || '');
  }, [deliveryHints]);

  const cancelEditing = useCallback(() => {
    setEditingEventId(null);
    setEditValue('');
  }, []);

  const saveDeliveryHint = useCallback((eventId: string) => {
    if (editValue.trim()) {
      setDeliveryHints(prev => ({ ...prev, [eventId]: editValue.trim() }));
    } else {
      setDeliveryHints(prev => {
        const updated = { ...prev };
        delete updated[eventId];
        return updated;
      });
    }
    setEditingEventId(null);
    setEditValue('');
    toast({
      title: "Delivery updated",
      description: editValue.trim() 
        ? `Added delivery hint: "${editValue.trim()}"` 
        : "Delivery hint removed",
    });
  }, [editValue, toast]);

  const playAudioForEvent = useCallback(async (event: ScriptEvent) => {
    if (!event.canSpeak || !event.voiceId) return false;
    
    setIsLoadingAudio(true);
    setAudioError(null);
    
    // Prepend delivery hint in brackets for backend to parse emotion settings
    const deliveryHint = deliveryHints[event.id];
    const textWithHint = deliveryHint 
      ? `[${deliveryHint}] ${event.content}` 
      : event.content;
    
    try {
      const response = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          voiceId: event.voiceId,
          text: textWithHint,
        }),
      });
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        throw new Error(errorData.error || 'Failed to generate audio');
      }
      
      const data = await response.json();
      
      if (audioRef.current) {
        audioRef.current.src = data.audioUrl;
        await audioRef.current.play();
        setIsLoadingAudio(false);
        return true;
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Audio playback failed';
      setAudioError(message);
      setIsLoadingAudio(false);
      toast({
        title: "TTS Error",
        description: message,
        variant: "destructive",
      });
      return false;
    }
    return false;
  }, [toast, deliveryHints]);

  const playFromIndex = useCallback(async (index: number) => {
    if (!script) return;
    
    const speakableIndex = findNextSpeakableIndex(index);
    if (speakableIndex === -1) {
      setPlaybackStatus('stopped');
      setCurrentEventIndex(-1);
      return;
    }
    
    setCurrentEventIndex(speakableIndex);
    setPlaybackStatus('playing');
    scrollToEvent(script.events[speakableIndex].id);
    
    const success = await playAudioForEvent(script.events[speakableIndex]);
    if (!success) {
      // If audio fails, try next line
      const nextIndex = findNextSpeakableIndex(speakableIndex + 1);
      if (nextIndex !== -1) {
        setTimeout(() => playFromIndex(nextIndex), 500);
      } else {
        setPlaybackStatus('stopped');
      }
    }
  }, [script, findNextSpeakableIndex, playAudioForEvent, scrollToEvent]);

  const handlePlay = useCallback(() => {
    if (playbackStatus === 'paused' && audioRef.current) {
      audioRef.current.play();
      setPlaybackStatus('playing');
    } else if (playbackStatus === 'stopped') {
      playFromIndex(0);
    }
  }, [playbackStatus, playFromIndex]);

  const handlePause = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      setPlaybackStatus('paused');
    }
  }, []);

  const handleStop = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setPlaybackStatus('stopped');
    setCurrentEventIndex(-1);
    setIsLoadingAudio(false);
    setAudioError(null);
  }, []);

  const handlePlayFromHere = useCallback((index: number) => {
    handleStop();
    setTimeout(() => playFromIndex(index), 100);
  }, [handleStop, playFromIndex]);

  // Handle audio end - play next speakable line
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    
    const handleEnded = () => {
      if (playbackStatus === 'playing' && script) {
        const nextIndex = findNextSpeakableIndex(currentEventIndex + 1);
        if (nextIndex !== -1) {
          playFromIndex(nextIndex);
        } else {
          setPlaybackStatus('stopped');
          setCurrentEventIndex(-1);
        }
      }
    };
    
    audio.addEventListener('ended', handleEnded);
    return () => audio.removeEventListener('ended', handleEnded);
  }, [playbackStatus, currentEventIndex, script, findNextSpeakableIndex, playFromIndex]);

  // Initialize audio element
  useEffect(() => {
    audioRef.current = new Audio();
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const renderEditControls = (event: ScriptEvent, index: number) => {
    if (!event.canSpeak) return null;
    
    const isEditing = editingEventId === event.id;
    const hasDeliveryHint = !!deliveryHints[event.id];
    
    if (isEditing) {
      return (
        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <Input
            value={editValue}
            onChange={(e) => setEditValue(e.target.value)}
            placeholder="e.g. softly, excited"
            className="w-36 h-8 text-sm"
            autoFocus
            onKeyDown={(e) => {
              if (e.key === 'Enter') saveDeliveryHint(event.id);
              if (e.key === 'Escape') cancelEditing();
            }}
            data-testid={`input-delivery-${index}`}
          />
          <Button 
            size="icon" 
            variant="ghost" 
            onClick={() => saveDeliveryHint(event.id)}
            data-testid={`button-save-delivery-${index}`}
          >
            <Check className="w-4 h-4" />
          </Button>
          <Button 
            size="icon" 
            variant="ghost" 
            onClick={cancelEditing}
            data-testid={`button-cancel-delivery-${index}`}
          >
            <X className="w-4 h-4" />
          </Button>
        </div>
      );
    }
    
    return (
      <Button
        size="icon"
        variant="ghost"
        onClick={(e) => {
          e.stopPropagation();
          startEditing(event.id);
        }}
        className={hasDeliveryHint ? 'text-primary' : ''}
        data-testid={`button-edit-delivery-${index}`}
      >
        <Pencil className="w-4 h-4" />
      </Button>
    );
  };

  const renderDeliveryBadge = (event: ScriptEvent, index: number) => {
    const hasDeliveryHint = !!deliveryHints[event.id];
    const isEditing = editingEventId === event.id;
    
    if (hasDeliveryHint && !isEditing) {
      return (
        <Badge variant="secondary" data-testid={`badge-delivery-${index}`}>
          {deliveryHints[event.id]}
        </Badge>
      );
    }
    return null;
  };

  const renderEvent = (event: ScriptEvent, index: number) => {
    const isCurrentlyPlaying = index === currentEventIndex && playbackStatus !== 'stopped';
    const isCompleted = currentEventIndex > index && playbackStatus !== 'stopped';
    
    const baseClasses = "transition-all duration-300";
    
    switch (event.type) {
      case 'act':
        return (
          <div 
            key={event.id}
            ref={(el) => el && eventRefs.current.set(event.id, el)}
            className={`${baseClasses} border-b-2 border-primary/20 pb-4 mb-8 mt-8 first:mt-0 ${isCurrentlyPlaying ? 'ring-2 ring-primary rounded-lg p-2' : ''}`}
            data-testid={`event-act-${index}`}
          >
            <div className="flex items-center gap-3">
              <Theater className="w-8 h-8 text-primary" />
              <div 
                className="flex-1 cursor-pointer"
                onClick={() => event.canSpeak && handlePlayFromHere(index)}
              >
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-3xl font-bold text-foreground" data-testid={`text-act-${index}`}>{event.content}</h1>
                  {renderDeliveryBadge(event, index)}
                </div>
              </div>
              {renderEditControls(event, index)}
            </div>
          </div>
        );
        
      case 'scene':
        return (
          <div 
            key={event.id}
            ref={(el) => el && eventRefs.current.set(event.id, el)}
            className={`${baseClasses} ml-4 mb-6 mt-6 ${isCurrentlyPlaying ? 'ring-2 ring-primary rounded-lg p-2' : ''}`}
            data-testid={`event-scene-${index}`}
          >
            <div className="flex items-center gap-2">
              <Clapperboard className="w-6 h-6 text-muted-foreground" />
              <div 
                className="flex-1 cursor-pointer"
                onClick={() => event.canSpeak && handlePlayFromHere(index)}
              >
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-2xl font-semibold text-foreground" data-testid={`text-scene-${index}`}>{event.content}</h2>
                  {renderDeliveryBadge(event, index)}
                </div>
              </div>
              {renderEditControls(event, index)}
            </div>
          </div>
        );
        
      case 'song_header':
        return (
          <div 
            key={event.id}
            ref={(el) => el && eventRefs.current.set(event.id, el)}
            className={`${baseClasses} ml-4 my-6 ${isCurrentlyPlaying ? 'ring-2 ring-primary rounded-lg' : ''}`}
            data-testid={`event-song-${index}`}
          >
            <Card className="bg-accent/30 border-accent p-4">
              <div className="flex items-center gap-3">
                <Music className="w-6 h-6 text-primary" />
                <div 
                  className="flex-1 cursor-pointer"
                  onClick={() => event.canSpeak && handlePlayFromHere(index)}
                >
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-xl font-semibold text-foreground" data-testid={`text-song-title-${index}`}>{event.content}</h3>
                    {renderDeliveryBadge(event, index)}
                  </div>
                </div>
                {renderEditControls(event, index)}
              </div>
            </Card>
          </div>
        );
        
      case 'song_lyric':
        return (
          <div 
            key={event.id}
            ref={(el) => el && eventRefs.current.set(event.id, el)}
            className={`${baseClasses} ml-8 my-1`}
            data-testid={`event-lyric-${index}`}
          >
            <div className="flex items-start gap-2 py-1 px-3 rounded-md bg-accent/10 text-muted-foreground">
              {event.speaker && (
                <span className="font-medium text-sm min-w-[120px]" data-testid={`text-lyric-speaker-${index}`}>[{event.speaker}]</span>
              )}
              <span className="text-sm italic" data-testid={`text-lyric-content-${index}`}>{event.content}</span>
            </div>
          </div>
        );
        
      case 'stage_direction':
        return (
          <div 
            key={event.id}
            ref={(el) => el && eventRefs.current.set(event.id, el)}
            className={`${baseClasses} ml-8 my-3 ${isCurrentlyPlaying ? 'ring-2 ring-primary rounded-lg p-1' : ''}`}
            data-testid={`event-direction-${index}`}
          >
            <div className="border-l-2 border-muted pl-4 py-2 flex items-center gap-2">
              <div 
                className="flex-1 cursor-pointer"
                onClick={() => event.canSpeak && handlePlayFromHere(index)}
              >
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="text-base italic text-muted-foreground" data-testid={`text-direction-${index}`}>{event.content}</p>
                  {renderDeliveryBadge(event, index)}
                </div>
              </div>
              {renderEditControls(event, index)}
            </div>
          </div>
        );
        
      case 'dialogue':
        return (
          <div 
            key={event.id}
            ref={(el) => el && eventRefs.current.set(event.id, el)}
            className={`${baseClasses} ml-4 my-3`}
          >
            <Card 
              className={`
                p-4 transition-all duration-200
                ${isCurrentlyPlaying 
                  ? 'ring-2 ring-primary shadow-lg bg-primary/5' 
                  : isCompleted 
                    ? 'opacity-60' 
                    : 'hover-elevate'
                }
              `}
              data-testid={`dialogue-line-${index}`}
            >
              <div className="flex items-start gap-3">
                <div className="flex-shrink-0 flex items-center gap-2">
                  <MessageSquare className={`w-5 h-5 ${isCurrentlyPlaying ? 'text-primary' : 'text-muted-foreground'}`} />
                  {isCurrentlyPlaying && isLoadingAudio && (
                    <Loader2 className="w-4 h-4 animate-spin text-primary" />
                  )}
                  {isCurrentlyPlaying && !isLoadingAudio && (
                    <Volume2 className="w-4 h-4 text-primary animate-pulse" />
                  )}
                </div>
                <div 
                  className="flex-1 min-w-0 cursor-pointer"
                  onClick={() => event.canSpeak && handlePlayFromHere(index)}
                >
                  <div className="flex items-center gap-2 mb-1 flex-wrap">
                    <span className="font-semibold text-sm uppercase tracking-wide text-foreground" data-testid={`text-speaker-${index}`}>
                      {event.speaker}
                    </span>
                    {!event.canSpeak && (
                      <Badge variant="outline" data-testid={`badge-in-song-${index}`}>In Song</Badge>
                    )}
                    {renderDeliveryBadge(event, index)}
                  </div>
                  <p className="text-lg leading-relaxed text-foreground" data-testid={`text-dialogue-${index}`}>{event.content}</p>
                </div>
                {renderEditControls(event, index)}
              </div>
            </Card>
          </div>
        );
        
      default:
        return null;
    }
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background">
        <div className="max-w-4xl mx-auto p-6">
          <Skeleton className="h-12 w-64 mb-8" />
          <div className="space-y-4">
            {[...Array(10)].map((_, i) => (
              <Skeleton key={i} className="h-24 w-full" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <Card className="p-8 max-w-md text-center">
          <AlertCircle className="w-12 h-12 text-destructive mx-auto mb-4" />
          <h2 className="text-xl font-semibold mb-2">Failed to Load Script</h2>
          <p className="text-muted-foreground">
            {error instanceof Error ? error.message : 'An unexpected error occurred'}
          </p>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-50 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 border-b">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-4">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3">
              <Theater className="w-8 h-8 text-primary" />
              <h1 className="text-xl font-bold text-foreground truncate" data-testid="text-script-title">
                {script?.title || 'Script Rehearsal'}
              </h1>
            </div>
            
            {/* Playback Controls */}
            <div className="flex items-center gap-2">
              {audioError && (
                <Badge variant="destructive" className="mr-2" data-testid="badge-audio-error">
                  <AlertCircle className="w-3 h-3 mr-1" />
                  Error
                </Badge>
              )}
              
              {playbackStatus === 'playing' ? (
                <Button 
                  size="icon" 
                  variant="outline"
                  onClick={handlePause}
                  data-testid="button-pause"
                >
                  <Pause className="w-5 h-5" />
                </Button>
              ) : (
                <Button 
                  size="icon" 
                  variant="default"
                  onClick={handlePlay}
                  disabled={isLoadingAudio}
                  data-testid="button-play"
                >
                  {isLoadingAudio ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    <Play className="w-5 h-5" />
                  )}
                </Button>
              )}
              
              <Button 
                size="icon" 
                variant="outline"
                onClick={handleStop}
                disabled={playbackStatus === 'stopped'}
                data-testid="button-stop"
              >
                <Square className="w-5 h-5" />
              </Button>
              
              {currentEventIndex >= 0 && script && (
                <Badge variant="secondary" className="ml-2" data-testid="badge-playback-position">
                  Line {currentEventIndex + 1} / {script.events.length}
                </Badge>
              )}
            </div>
          </div>
        </div>
      </header>
      
      {/* Script Content */}
      <main className="flex-1">
        <ScrollArea className="h-[calc(100vh-80px)]">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
            {script?.events.map((event, index) => renderEvent(event, index))}
            
            {/* End of Script */}
            <div className="text-center py-12 text-muted-foreground">
              <Theater className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p className="text-lg">End of Script</p>
            </div>
          </div>
        </ScrollArea>
      </main>
    </div>
  );
}
