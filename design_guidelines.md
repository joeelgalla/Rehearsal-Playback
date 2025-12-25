# Design Guidelines: Musical Script Rehearsal Playback App

## Design Approach
**System Selected:** Material Design (content-rich app with strong visual feedback for playback states)

**Justification:** This is a utility-focused application for rehearsing musical scripts. The priority is clarity, readability, and functional playback controls. Material Design provides excellent patterns for media playback interfaces and content hierarchy.

## Core Design Elements

### A. Typography
- **Primary Font:** Inter or Roboto via Google Fonts CDN
- **Script Content:** 
  - Act headings: text-3xl font-bold
  - Scene headings: text-2xl font-semibold  
  - Dialogue: text-lg leading-relaxed
  - Stage directions: text-base italic opacity-70
  - Character names: text-base font-semibold uppercase tracking-wide
- **UI Elements:** text-sm to text-base for controls and metadata

### B. Layout System
**Spacing Units:** Tailwind units of 2, 4, 6, and 8 (p-2, m-4, gap-6, py-8, etc.)

**Structure:**
- Two-column layout on desktop (lg:grid-cols-[1fr_400px])
  - Left: Script content (max-w-4xl mx-auto)
  - Right: Fixed playback control panel
- Single column on mobile with fixed bottom controls
- Container padding: px-4 sm:px-6 lg:px-8

### C. Component Library

**Playback Control Panel:**
- Fixed position sidebar (desktop) or bottom bar (mobile)
- Contains: Play/Pause/Stop buttons (w-12 h-12 rounded-full)
- Progress indicator showing current line position
- Current speaker/character display
- Voice settings toggle

**Script Display:**
- Sequential list of parsed events
- Each dialogue line as clickable card (p-4 rounded-lg)
- Visual hierarchy using spacing and typography weight
- Active/playing state: elevated card with subtle glow effect (shadow-lg ring-2)
- Hover state: subtle background shift (hover:bg-opacity-50)

**Event Type Indicators:**
- Act/Scene headers: border-l-4 pl-4 mb-6
- Song sections: bg-opacity-10 rounded-lg p-6 with "SONG" badge
- Stage directions: ml-8 border-l-2 pl-4
- Dialogue: standard spacing with character name prominent

**Error States:**
- Toast notifications for TTS failures (fixed top-4 right-4)
- Inline error messages with icon (text-sm text-red-600)

### D. Interactive States

**Playback Indicators:**
- Currently playing line: ring-2 ring-blue-500 bg-blue-50
- Completed lines: opacity-60
- Upcoming lines: full opacity
- Song sections (skipped): bg-yellow-50 with "Skipped" badge

**Clickable Lines:**
- Cursor-pointer on all dialogue
- Subtle scale transform on click (active:scale-[0.98])
- Clear visual feedback when selected

**Loading States:**
- Skeleton screens for initial script load
- Spinner for TTS generation (inline with dialogue line)
- Disabled state for controls during loading

## Navigation & Controls

**Top Bar:**
- App title/logo (text-xl font-bold)
- Script metadata (act/scene progress)
- Settings icon (voice configuration)

**Playback Controls:**
- Large primary action buttons (Play/Pause)
- Secondary controls (Stop, Skip) smaller
- Progress bar showing playback timeline
- "Play from here" appears on line hover

## Content Presentation

**Script Hierarchy:**
1. Acts: Full-width headers with divider lines (border-b-2 pb-4 mb-8)
2. Scenes: Indented headers (ml-4)
3. Songs: Highlighted sections with distinct treatment
4. Dialogue: Clean, readable blocks with generous line-height (leading-8)
5. Stage directions: Visually subdued but present

**Readability:**
- Max-width on script content (max-w-prose)
- Ample line spacing for dialogue (space-y-4)
- Clear visual breaks between events
- Sufficient contrast for extended reading sessions

## Responsive Behavior

**Desktop (lg:):** Two-column with fixed sidebar
**Tablet (md:):** Single column with sticky bottom controls
**Mobile (base):** Full-width content, compact bottom control bar

**Breakpoint-specific:**
- Script padding: px-4 md:px-6 lg:px-8
- Font sizes scale down on mobile
- Control panel transforms from sidebar to bottom sheet