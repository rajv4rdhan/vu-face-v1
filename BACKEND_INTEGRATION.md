# Backend Integration Guide

This document explains how to integrate your backend API with the VRM Voice Agent system.

## WebSocket Connection

### Connection URL Format
```
ws://your-server.com/api/v1/ws/agent?user_id={user_id}&session_id={session_id}
```

### Client → Server Messages

#### Text Message
```json
{
  "type": "text",
  "content": "Hello, how are you?"
}
```

#### Audio Message
```json
{
  "type": "audio",
  "content": "base64_encoded_audio_data_here..."
}
```

**Audio Format:**
- Encoding: Base64
- Container: WebM (Opus codec) or OGG
- Sample Rate: 48kHz
- Channels: Mono
- Bitrate: 128kbps

## Server → Client Messages

### 1. Connection Acknowledgment
```json
{
  "type": "connection",
  "message": "Connected successfully",
  "user_id": "user_123",
  "session_id": "session_456"
}
```

### 2. Transcription Result
```json
{
  "type": "transcription",
  "text": "Hello, how are you?"
}
```

### 3. Agent Response (Main Message Type)
```json
{
  "type": "agent_response",
  "text": "I'm doing great! How can I help you today?",
  "expression": "happy",
  "emotion": "cheerful",
  "actions": ["Happy Idle", "Wave"],
  "audio": "base64_encoded_audio_response...",
  "audio_format": "mp3"
}
```

#### Field Details

| Field | Required | Type | Description |
|-------|----------|------|-------------|
| `type` | ✅ | string | Must be `"agent_response"` |
| `text` | ✅ | string | Text content of the response |
| `expression` | ❌ | string | VRM expression to display |
| `emotion` | ❌ | string | Emotion label (display only) |
| `actions` | ❌ | array | VRMA animation names to play |
| `audio` | ❌ | string | Base64-encoded audio |
| `audio_format` | ❌ | string | `"mp3"` or `"wav"` |

### 4. Error Message
```json
{
  "type": "error",
  "message": "Failed to process audio",
  "code": "AUDIO_PROCESSING_ERROR"
}
```

## Expression Mapping

Map your AI's emotional state to VRM expressions:

| Backend Emotion | VRM Expression | Use Case |
|----------------|----------------|----------|
| happy, joyful, excited | `happy` | Positive responses |
| sad, disappointed | `sad` | Empathetic responses |
| surprised, shocked | `surprised` | Unexpected information |
| angry, frustrated | `angry` | Strong disagreement |
| calm, peaceful | `relaxed` | Meditation, calming |
| neutral, thinking | `neutral` | Default state |

## Action/Animation Mapping

Map conversational actions to VRMA animations:

| Backend Action | VRMA Animation | Description |
|---------------|----------------|-------------|
| greeting, wave | `Arm Stretching` | Greeting gesture |
| idle, waiting | `Breathing Idle` | Default idle |
| happy, celebrate | `Happy Idle` | Happy idle state |
| thinking, pondering | `Look Around` | Looking around |
| explaining, talking | `Weight Shift` | Natural movement |

### Animation Naming Tips

The system uses **fuzzy matching**, so you can use simplified names:
- `"wave"` → matches `"Arm Stretching.vrma"`
- `"happy"` → matches `"Happy Idle.vrma"`
- `"idle"` → matches `"Breathing Idle.vrma"`

## Audio Response Format

### Supported Formats
- **MP3**: Recommended for smaller file sizes
- **WAV**: Better quality, larger files

### Audio Requirements
- **Sample Rate**: 16kHz - 48kHz
- **Channels**: Mono or Stereo
- **Bitrate**: 64kbps - 192kbps recommended
- **Encoding**: Base64 string

### Example Audio Encoding (Python)
```python
import base64

def encode_audio_to_base64(audio_file_path):
    with open(audio_file_path, 'rb') as audio_file:
        audio_data = audio_file.read()
        base64_audio = base64.b64encode(audio_data).decode('utf-8')
    return base64_audio

# Usage
audio_base64 = encode_audio_to_base64('response.mp3')
```

### Example Audio Encoding (Node.js)
```javascript
const fs = require('fs');

function encodeAudioToBase64(audioFilePath) {
    const audioBuffer = fs.readFileSync(audioFilePath);
    return audioBuffer.toString('base64');
}

// Usage
const audioBase64 = encodeAudioToBase64('response.mp3');
```

## Complete Example Response

```json
{
  "type": "agent_response",
  "text": "Hello! I'm so happy to see you today! How can I assist you?",
  "expression": "happy",
  "emotion": "cheerful",
  "actions": ["Happy Idle"],
  "audio": "SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4Ljc2LjEwMAAAAAAAAAAAAAAA//tQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAWGluZwAAAA8AAAACAAADhAC7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7u7//////////////////////////////////////////////////////////////////8AAAAATGF2YzU4LjEzAAAAAAAAAAAAAAAAJAAAAAAAAAAAA4Rjr...",
  "audio_format": "mp3"
}
```

## Implementation Examples

### Python (FastAPI + WebSocket)

```python
from fastapi import FastAPI, WebSocket
import base64
import json

app = FastAPI()

@app.websocket("/api/v1/ws/agent")
async def websocket_endpoint(websocket: WebSocket, user_id: str, session_id: str):
    await websocket.accept()
    
    # Send connection acknowledgment
    await websocket.send_json({
        "type": "connection",
        "message": "Connected successfully",
        "user_id": user_id,
        "session_id": session_id
    })
    
    try:
        while True:
            # Receive message from client
            data = await websocket.receive_json()
            
            if data["type"] == "text":
                # Process text input
                user_text = data["content"]
                
                # Your AI processing here...
                response_text = process_ai_response(user_text)
                response_audio = generate_speech(response_text)
                
                # Send agent response
                await websocket.send_json({
                    "type": "agent_response",
                    "text": response_text,
                    "expression": "happy",
                    "emotion": "helpful",
                    "actions": ["Happy Idle"],
                    "audio": base64.b64encode(response_audio).decode('utf-8'),
                    "audio_format": "mp3"
                })
                
            elif data["type"] == "audio":
                # Process audio input
                audio_base64 = data["content"]
                audio_bytes = base64.b64decode(audio_base64)
                
                # Transcribe audio
                transcription = transcribe_audio(audio_bytes)
                
                # Send transcription
                await websocket.send_json({
                    "type": "transcription",
                    "text": transcription
                })
                
                # Process and respond...
                
    except Exception as e:
        await websocket.send_json({
            "type": "error",
            "message": str(e)
        })
```

### Node.js (Express + ws)

```javascript
const express = require('express');
const WebSocket = require('ws');
const app = express();

const wss = new WebSocket.Server({ port: 8000 });

wss.on('connection', (ws, req) => {
    const params = new URLSearchParams(req.url.split('?')[1]);
    const userId = params.get('user_id');
    const sessionId = params.get('session_id');
    
    // Send connection acknowledgment
    ws.send(JSON.stringify({
        type: 'connection',
        message: 'Connected successfully',
        user_id: userId,
        session_id: sessionId
    }));
    
    ws.on('message', async (message) => {
        const data = JSON.parse(message);
        
        if (data.type === 'text') {
            // Process text input
            const userText = data.content;
            
            // Your AI processing here...
            const responseText = await processAIResponse(userText);
            const responseAudio = await generateSpeech(responseText);
            
            // Send agent response
            ws.send(JSON.stringify({
                type: 'agent_response',
                text: responseText,
                expression: 'happy',
                emotion: 'helpful',
                actions: ['Happy Idle'],
                audio: responseAudio.toString('base64'),
                audio_format: 'mp3'
            }));
        }
        
        if (data.type === 'audio') {
            // Process audio input
            const audioBuffer = Buffer.from(data.content, 'base64');
            
            // Transcribe audio
            const transcription = await transcribeAudio(audioBuffer);
            
            // Send transcription
            ws.send(JSON.stringify({
                type: 'transcription',
                text: transcription
            }));
            
            // Process and respond...
        }
    });
});
```

## Testing Your Integration

1. **Start your backend server**
2. **Open the VRM application** (`npm run dev`)
3. **Update WebSocket URL** in the UI
4. **Click Connect**
5. **Send test messages** via text or voice

### Test Checklist

- [ ] WebSocket connection establishes successfully
- [ ] Text messages are received and processed
- [ ] Audio messages are received and transcribed
- [ ] Agent responses display correct text
- [ ] Expressions change based on response
- [ ] Animations play based on actions
- [ ] Audio plays with lip sync
- [ ] Lip movements match audio pitch/volume

## Debugging Tips

### Enable Console Logging
The frontend logs all WebSocket messages to the browser console:
```javascript
console.log('Received:', data);
```

### Common Issues

**Expression not changing:**
- Verify expression name is lowercase in response
- Check VRM model supports the expression

**Animation not playing:**
- Verify animation name matches VRMA file
- Check `vrma-list.json` includes the animation
- Use fuzzy matching (partial names work)

**No lip sync:**
- Ensure audio is base64 encoded correctly
- Verify audio format is MP3 or WAV
- Check audio contains actual speech (not silence)

**Audio not playing:**
- Check browser console for decoding errors
- Verify `audio_format` matches actual format
- Test audio file independently

## Performance Optimization

### Audio Streaming (Advanced)
For lower latency, consider streaming audio in chunks:

```json
{
  "type": "audio_chunk",
  "chunk_index": 0,
  "total_chunks": 5,
  "audio": "base64_chunk_data...",
  "audio_format": "mp3"
}
```

### Expression Prediction
Send expression before audio completes:

```json
{
  "type": "agent_response",
  "text": "I'm thinking about that...",
  "expression": "neutral",
  "actions": ["Look Around"]
}
```

Then follow with audio:

```json
{
  "type": "audio_update",
  "audio": "base64_audio...",
  "audio_format": "mp3"
}
```

## Security Considerations

- **Validate audio size**: Limit base64 audio to reasonable sizes (< 10MB)
- **Rate limiting**: Implement rate limits on WebSocket messages
- **Authentication**: Add token-based auth to WebSocket connection
- **Input sanitization**: Sanitize text inputs before processing

## Support

For issues or questions:
1. Check browser console for errors
2. Verify WebSocket message format
3. Test with example messages above
4. Review network tab for WebSocket frames
