# VRM Voice Agent Integration

A real-time VRM avatar system with WebSocket integration for AI voice agents. Features dynamic expressions, VRMA animations, and audio-driven lip sync.

## Features

### 🎭 Dynamic Expression System
- Real-time expression changes based on backend API responses
- Supports: neutral, happy, sad, surprised, angry, relaxed, and look directions
- Smooth transitions between expressions

### 🎬 VRMA Animation Control
- Dynamic animation playback triggered by backend actions
- Animation mapping system for flexible action names
- Smooth animation transitions with fade in/out
- Automatic fallback to idle animations

### 🎤 Audio-Driven Lip Sync
- Real-time lip synchronization based on audio frequency analysis
- Pitch-based mouth shape selection:
  - **Low frequencies** → 'oh', 'ou' (vowel sounds)
  - **Mid frequencies** → 'aa' (open mouth)
  - **High frequencies** → 'ee', 'ih' (closed mouth)
- Volume-based mouth movement intensity
- Smooth interpolation for natural movement

### 🔌 WebSocket Integration
- Real-time bidirectional communication
- Text and voice input support
- Audio recording with MediaRecorder API
- Automatic reconnection handling

## Backend API Format

Your backend should send WebSocket messages in this format:

```json
{
  "type": "agent_response",
  "text": "Hello! How can I help you today?",
  "expression": "happy",
  "emotion": "friendly",
  "actions": ["Wave", "Happy Idle"],
  "audio": "<base64_encoded_audio>",
  "audio_format": "mp3"
}
```

### Message Fields

| Field | Type | Description |
|-------|------|-------------|
| `type` | string | Message type: `"agent_response"`, `"transcription"`, `"error"`, etc. |
| `text` | string | Text content of the response |
| `expression` | string | Expression name: `"neutral"`, `"happy"`, `"sad"`, `"surprised"`, `"angry"`, `"relaxed"` |
| `emotion` | string | Emotion label (for display only) |
| `actions` | array | List of VRMA animation names to play |
| `audio` | string | Base64-encoded audio data |
| `audio_format` | string | Audio format: `"mp3"` or `"wav"` |

## Available Expressions

The system supports these VRM expressions:
- `neutral` - Default neutral face
- `happy` - Smiling, cheerful
- `sad` - Sad, downcast
- `surprised` - Wide-eyed surprise
- `angry` - Angry expression
- `relaxed` - Calm, relaxed
- `lookDown`, `lookLeft`, `lookRight`, `lookUp` - Directional gazes

## Available Animations

Current VRMA animations (add more to `/public/` folder):
- `Arm Stretching` - Stretching arms
- `Breathing Idle` - Default idle breathing
- `Happy Idle` - Happy idle animation
- `Look Around` - Looking around
- `Weight Shift` - Weight shifting

### Adding New Animations

1. Place `.vrma` files in the `/public/` folder
2. Run `npm run gen:vrma-list` to update the manifest
3. Reference animations by name in backend `actions` field

The system uses fuzzy matching, so these all work:
- `"Happy Idle"` → matches `Happy Idle.vrma`
- `"happy"` → matches `Happy Idle.vrma`
- `"wave"` → matches `Arm Stretching.vrma` (if you rename it)

## Lip Sync Implementation

The lip sync system analyzes audio in real-time using the Web Audio API:

### How It Works

1. **Audio Analysis**: Uses `AnalyserNode` to extract frequency data
2. **Frequency Bands**: Divides audio into low/mid/high frequency ranges
3. **Mouth Shape Mapping**:
   ```javascript
   Low Freq (0-5)   → 'oh', 'ou' weights
   Mid Freq (5-15)  → 'aa' weight
   High Freq (15-30) → 'ee', 'ih' weights
   ```
4. **Volume Scaling**: Mouth movement intensity based on audio volume
5. **Smooth Interpolation**: 20Hz lerp for natural transitions

### Customizing Lip Sync

Edit the `updateMouth()` function in `src/main.js`:

```javascript
// Adjust frequency ranges
const lowFreq = lipSyncData.slice(0, 5).reduce((a, b) => a + b, 0) / 5;
const midFreq = lipSyncData.slice(5, 15).reduce((a, b) => a + b, 0) / 10;
const highFreq = lipSyncData.slice(15, 30).reduce((a, b) => a + b, 0) / 15;

// Adjust mouth shape weights
let mouthWeights = {
  'aa': midFreq / 128 * volume,
  'ee': highFreq / 128 * volume * 0.8,
  'ih': highFreq / 128 * volume * 0.6,
  'oh': lowFreq / 128 * volume * 0.7,
  'ou': lowFreq / 128 * volume * 0.5,
};

// Adjust smoothing speed (higher = faster response)
const smoothed = THREE.MathUtils.lerp(currentValue, targetValue, deltaTime * 20);
```

## Setup

### Installation

```bash
npm install
```

### Development

```bash
npm run dev
```

### Build

```bash
npm run build
```

### Generate Animation Manifest

```bash
npm run gen:vrma-list
```

## WebSocket Configuration

Default WebSocket URL: `ws://localhost:8000/api/v1/ws/agent`

The client sends:
- **Text messages**: `{ "type": "text", "content": "message" }`
- **Audio messages**: `{ "type": "audio", "content": "<base64_audio>" }`

Audio is recorded as:
- Format: WebM with Opus codec (fallback to OGG)
- Sample rate: 48kHz
- Channels: Mono
- Bitrate: 128kbps

## Project Structure

```
├── public/
│   ├── *.vrma                    # VRMA animation files
│   ├── *.vrm                     # VRM model file
│   └── vrma-list.json           # Auto-generated animation manifest
├── src/
│   └── main.js                  # Main application logic
├── scripts/
│   └── generate-vrma-manifest.mjs  # Manifest generator
├── index.html                   # Main HTML file
└── package.json
```

## Key Components

### WebSocket Handler
- Connection management
- Message parsing and routing
- Audio recording and transmission

### Animation System
- VRMA clip loading and management
- Animation mapping and playback
- Smooth transitions

### Expression System
- VRM expression management
- Expression blending
- Automatic blinking

### Lip Sync Engine
- Real-time audio analysis
- Frequency-based mouth shape selection
- Smooth mouth movement interpolation

## Browser Compatibility

- Chrome/Edge: Full support
- Firefox: Full support
- Safari: Requires user gesture for audio playback

## Troubleshooting

### No lip sync movement
- Check browser console for audio decoding errors
- Verify audio format is supported (MP3 or WAV)
- Ensure audio contains actual speech (not silence)

### Animations not playing
- Run `npm run gen:vrma-list` to regenerate manifest
- Check animation names match backend `actions` field
- Verify `.vrma` files are in `/public/` folder

### Expression not changing
- Verify VRM model supports the expression preset
- Check expression name matches available expressions
- Some models may not have all expression presets

### WebSocket connection fails
- Verify backend server is running
- Check WebSocket URL is correct
- Ensure CORS is configured on backend

## License

MIT
