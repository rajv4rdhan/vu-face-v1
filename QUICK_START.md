# Quick Start Guide

## Simplified VRM Voice Agent

This is a streamlined version with minimal UI - just the character and two buttons.

## Features

- **Auto-connect**: Automatically connects to WebSocket on page load
- **Hold to Speak**: Press and hold the button to record voice
- **Hard Refresh**: Reload the page completely
- **Clean UI**: Only the character is visible with minimal controls

## Usage

### 1. Start Development Server

```bash
npm run dev
```

### 2. Configure WebSocket URL

Edit `src/main.js` and change the WebSocket URL:

```javascript
const WS_URL = 'ws://localhost:8000/api/v1/ws/agent';
```

Change to your backend URL:

```javascript
const WS_URL = 'ws://your-backend.com/api/v1/ws/agent';
```

### 3. Open in Browser

Navigate to `http://localhost:5173` (or the URL shown by Vite)

The page will automatically:
- Load the VRM character
- Connect to your WebSocket backend
- Enable the "Hold to Speak" button when ready

## Controls

### 🎤 Hold to Speak Button
- **Press and hold** to start recording
- **Release** to send the audio to your backend
- Button turns red while recording

### 🔄 Refresh Button
- Click to perform a hard refresh (reload the page)
- Useful for resetting the connection or clearing state

## Backend Response Format

Your backend should send responses in this format:

```json
{
  "type": "agent_response",
  "text": "Hello! How can I help you?",
  "expression": "happy",
  "actions": ["Happy Idle"],
  "audio": "base64_encoded_audio...",
  "audio_format": "mp3"
}
```

## What Happens Automatically

1. **Page loads** → VRM model loads
2. **Model ready** → WebSocket connects automatically
3. **Connected** → "Hold to Speak" button enables
4. **You speak** → Audio sent to backend
5. **Backend responds** → Character:
   - Changes expression
   - Plays animation
   - Speaks with lip sync

## Auto-Reconnect

If the WebSocket disconnects, it will automatically try to reconnect up to 5 times with a 2-second delay between attempts.

## Customization

### Change WebSocket URL

Edit `src/main.js`:

```javascript
const WS_URL = 'ws://your-server.com/ws/agent';
```

### Change Background Color

Edit `src/main.js`:

```javascript
scene.background = new THREE.Color(0x1a1a2e); // Dark blue
```

Change to any hex color:
```javascript
scene.background = new THREE.Color(0x000000); // Black
scene.background = new THREE.Color(0xffffff); // White
scene.background = new THREE.Color(0x2c3e50); // Dark gray
```

### Change Button Position

Edit `index.html`:

```css
.control-panel {
    bottom: 30px; /* Distance from bottom */
    left: 50%;    /* Centered horizontally */
}
```

### Change Button Style

Edit `index.html` CSS:

```css
.btn-record {
    background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
    padding: 20px 50px;
    font-size: 18px;
}
```

## Troubleshooting

### Button stays disabled
- Check browser console for WebSocket connection errors
- Verify backend server is running
- Check WebSocket URL is correct

### No audio playback
- Check browser console for audio decoding errors
- Verify backend sends base64-encoded audio
- Ensure audio format matches `audio_format` field

### No lip sync
- Verify audio contains actual speech (not silence)
- Check browser console for Web Audio API errors
- Try different audio formats (MP3 vs WAV)

### Character not visible
- Check browser console for VRM loading errors
- Verify VRM file exists in `/public/` folder
- Check file path in `src/main.js`

## Browser Console

Open browser console (F12) to see:
- WebSocket connection status
- Animation loading progress
- Audio playback status
- Any errors or warnings

## Production Build

```bash
npm run build
```

Deploy the `dist/` folder to your web server.

## Notes

- Microphone permission required for voice recording
- WebSocket must support binary messages for audio
- Audio is sent as base64-encoded WebM/Opus
- Lip sync uses Web Audio API frequency analysis
