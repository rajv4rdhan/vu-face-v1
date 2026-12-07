import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import {
  VRMAnimationLoaderPlugin,
  createVRMAnimationClip,
} from '@pixiv/three-vrm-animation';
import { AnimationSystem } from './animationSystem.js';
import { AQISystem } from './aqiSystem.js';

const app = document.querySelector('#app');
const recordBtn = document.querySelector('#recordBtn');
const refreshBtn = document.querySelector('#refreshBtn');

// WebSocket configuration
// const WS_URL = 'ws://localhost:8000/api/v1/ws/agent';
const WS_URL = 'wss://vuapi1.certifica.in/api/v1/ws/agent';

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xf5f5f5);

const camera = new THREE.PerspectiveCamera(35, window.innerWidth / window.innerHeight, 0.1, 100);
camera.position.set(0.0, 1.4, 2.2);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(window.devicePixelRatio);
renderer.setSize(window.innerWidth, window.innerHeight);
app.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.set(0.0, 1.3, 0.0);
controls.update();

scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 1.2));

const dirLight = new THREE.DirectionalLight(0xffffff, 1.0);
dirLight.position.set(1, 2, 3);
scene.add(dirLight);

const clock = new THREE.Clock();
let currentVrm = null;
let mixer = null;
let animationSystem = null; // Animation system instance
let aqiSystem = null; // AQI system instance
let animationClips = [];
let animationMap = new Map();
let selectedExpression = 'neutral';
let forceBlink = false;
let elapsed = 0;

// WebSocket state
let ws = null;
let isRecording = false;
let mediaRecorder = null;
let audioChunks = [];
let reconnectAttempts = 0;

// Speech and lip sync state
let isSpeaking = false;
let audioContext = null;
let audioAnalyser = null;
let lipSyncData = null;
let currentAudioSource = null;

const mouthKeys = ['aa', 'ee', 'ih', 'oh', 'ou'];
const staticExpressionKeys = [
  'neutral',
  'happy',
  'sad',
  'surprised',
  'angry',
  'relaxed',
  'lookDown',
  'lookLeft',
  'lookRight',
  'lookUp',
];

const mouthState = {
  activeKey: 'aa',
  currentValue: 0,
  targetValue: 0,
  nextSwitchAt: 0,
  lipSyncEnabled: false,
};

const blinkState = {
  nextBlinkAt: 1.8,
  inBlink: false,
  progress: 0,
  duration: 0.14,
};

const vrmLoader = new GLTFLoader();
vrmLoader.register((parser) => new VRMLoaderPlugin(parser));

const vrmaLoader = new GLTFLoader();
vrmaLoader.register((parser) => new VRMAnimationLoaderPlugin(parser));

wireUI();
loadModelAndAnimations();

// Initialize AQI system
aqiSystem = new AQISystem(scene);
aqiSystem.start();

// Check supported audio formats
checkAudioFormats();

// Auto-connect on page load
setTimeout(() => {
  connectWebSocket();
}, 1000);

// ============================================================================
// Audio Format Detection
// ============================================================================

function checkAudioFormats() {
  console.log('=== Audio Format Support ===');
  const formats = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/ogg',
    'audio/mp4',
    'audio/wav',
    'audio/mpeg'
  ];
  
  formats.forEach(format => {
    const supported = MediaRecorder.isTypeSupported(format);
    console.log(`${format}: ${supported ? '✓ Supported' : '✗ Not supported'}`);
  });
  console.log('===========================');
}

// ============================================================================
// UI Event Handlers
// ============================================================================

function wireUI() {
  refreshBtn.addEventListener('click', () => {
    location.reload();
  });

  recordBtn.addEventListener('mousedown', startRecording);
  recordBtn.addEventListener('mouseup', stopRecording);
  recordBtn.addEventListener('mouseleave', () => {
    if (isRecording) stopRecording();
  });

  recordBtn.addEventListener('touchstart', (e) => {
    e.preventDefault();
    startRecording();
  });
  recordBtn.addEventListener('touchend', (e) => {
    e.preventDefault();
    stopRecording();
  });
}

// ============================================================================
// WebSocket Connection
// ============================================================================

function connectWebSocket() {
  // Generate session ID based on current time (up to minutes)
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  const hours = String(now.getHours()).padStart(2, '0');
  const minutes = String(now.getMinutes()).padStart(2, '0');
  
  const sessionId = `session_${year}${month}${day}_${hours}${minutes}`;
  const userId = `user_${Date.now()}`;

  const fullUrl = `${WS_URL}?user_id=${userId}&session_id=${sessionId}`;

  console.log('Connecting to WebSocket:', fullUrl);
  console.log('Session ID:', sessionId);

  ws = new WebSocket(fullUrl);

  ws.onopen = () => {
    console.log('WebSocket connected');
    recordBtn.disabled = false;
    reconnectAttempts = 0;
  };

  ws.onmessage = (event) => {
    handleWebSocketMessage(JSON.parse(event.data));
  };

  ws.onerror = (error) => {
    console.error('WebSocket error:', error);
  };

  ws.onclose = () => {
    console.log('WebSocket disconnected');
    recordBtn.disabled = true;
    
    // Auto-reconnect without giving up: on a kiosk the network can be late
    // at boot or drop for a while. Back off from 2s to at most 30s.
    const delay = Math.min(2000 * 2 ** reconnectAttempts, 30000);
    reconnectAttempts++;
    console.log(`Reconnecting in ${delay / 1000}s (attempt ${reconnectAttempts})`);
    setTimeout(connectWebSocket, delay);
  };
}

function disconnectWebSocket() {
  if (ws) {
    ws.close();
    ws = null;
  }
}

async function startRecording() {
  if (isRecording || !ws) return;

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ 
      audio: {
        channelCount: 1,
        sampleRate: 48000,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      }
    });
    
    audioChunks = [];
    
    // Try multiple formats in order of preference
    let mimeType = '';
    const supportedTypes = [
      'audio/webm;codecs=opus',
      'audio/webm',
      'audio/ogg;codecs=opus',
      'audio/ogg',
      'audio/mp4',
      'audio/wav',
      '' // Let browser choose
    ];
    
    for (const type of supportedTypes) {
      if (type === '' || MediaRecorder.isTypeSupported(type)) {
        mimeType = type;
        console.log('Using audio format:', mimeType || 'browser default');
        break;
      }
    }
    
    const options = mimeType ? { mimeType, audioBitsPerSecond: 128000 } : {};
    
    try {
      mediaRecorder = new MediaRecorder(stream, options);
    } catch (e) {
      console.warn('Failed with options, trying without:', e);
      // Fallback: let browser choose format
      mediaRecorder = new MediaRecorder(stream);
      console.log('Using browser default format');
    }

    mediaRecorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        audioChunks.push(event.data);
      }
    };

    mediaRecorder.onstop = async () => {
      stream.getTracks().forEach(track => track.stop());
      
      if (audioChunks.length > 0) {
        const actualMimeType = mediaRecorder.mimeType || 'audio/webm';
        const audioBlob = new Blob(audioChunks, { type: actualMimeType });
        
        console.log('Recorded audio:', audioBlob.size, 'bytes, type:', actualMimeType);
        
        if (audioBlob.size > 1000) {
          await sendAudioMessage(audioBlob, actualMimeType);
        } else {
          console.warn('Audio too short:', audioBlob.size, 'bytes');
        }
      }
      
      audioChunks = [];
      mediaRecorder = null;
    };

    mediaRecorder.onerror = (event) => {
      console.error('MediaRecorder error:', event.error);
      stream.getTracks().forEach(track => track.stop());
    };

    mediaRecorder.start(100);
    isRecording = true;
    recordBtn.classList.add('recording');
    recordBtn.textContent = '🔴 Recording...';

  } catch (error) {
    console.error('Error accessing microphone:', error);
  }
}

function stopRecording() {
  if (!isRecording || !mediaRecorder) return;

  if (mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop();
  }
  
  isRecording = false;
  recordBtn.classList.remove('recording');
  recordBtn.textContent = 'Hold to Speak';
}

async function sendAudioMessage(audioBlob, mimeType) {
  const reader = new FileReader();
  reader.onload = () => {
    const base64Audio = reader.result.split(',')[1];
    
    // Determine format from mime type
    let format = 'webm';
    if (mimeType.includes('ogg')) {
      format = 'ogg';
    } else if (mimeType.includes('mp4')) {
      format = 'mp4';
    } else if (mimeType.includes('wav')) {
      format = 'wav';
    }
    
    const message = {
      type: 'audio',
      content: base64Audio,
      format: format,
      mime_type: mimeType
    };

    console.log('Sending audio:', format, mimeType);
    ws.send(JSON.stringify(message));
  };
  reader.readAsDataURL(audioBlob);
}

// ============================================================================
// WebSocket Message Handler
// ============================================================================

function handleWebSocketMessage(data) {
  console.log('Received:', data);

  switch (data.type) {
    case 'connection':
      console.log('Connection message:', data.message);
      break;

    case 'transcription':
      console.log('Transcription:', data.text);
      break;

    case 'agent_response':
      handleAgentResponse(data);
      break;

    case 'error':
      console.error('Server error:', data.message);
      setStatus('Error: ' + data.message, 'err');
      break;

    default:
      console.log('Unknown message type:', data.type);
  }
}

async function handleAgentResponse(data) {
  console.log('Agent response:', data);

  // Update expression
  if (data.expression) {
    selectedExpression = data.expression.toLowerCase();
  }

  // Play action animation
  if (data.actions && Array.isArray(data.actions) && data.actions.length > 0) {
    const actionName = data.actions[0];
    if (animationSystem) {
      animationSystem.playAction(actionName);
    }
  }

  // Play audio with lip sync
  if (data.audio) {
    const mimeType = data.audio_format === 'wav' ? 'audio/wav' : 'audio/mpeg';
    const audioBlob = base64ToBlob(data.audio, mimeType);
    await playAudioWithLipSync(audioBlob);
  }
}

function base64ToBlob(base64, mimeType) {
  const byteCharacters = atob(base64);
  const byteArrays = [];

  for (let i = 0; i < byteCharacters.length; i++) {
    byteArrays.push(byteCharacters.charCodeAt(i));
  }

  return new Blob([new Uint8Array(byteArrays)], { type: mimeType });
}

// ============================================================================
// Audio Playback and Lip Sync
// ============================================================================

async function playAudioWithLipSync(audioBlob) {
  if (!audioContext) {
    audioContext = new (window.AudioContext || window.webkitAudioContext)();
  }

  try {
    // Stop any currently playing audio
    if (currentAudioSource) {
      currentAudioSource.stop();
      currentAudioSource = null;
    }

    isSpeaking = true;
    mouthState.lipSyncEnabled = true;
    
    // Notify animation system about speaking state
    if (animationSystem) {
      animationSystem.setSpeaking(true);
    }

    const arrayBuffer = await audioBlob.arrayBuffer();
    const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);

    // Create analyser for lip sync
    audioAnalyser = audioContext.createAnalyser();
    audioAnalyser.fftSize = 256;
    audioAnalyser.smoothingTimeConstant = 0.8;

    // Create audio source
    currentAudioSource = audioContext.createBufferSource();
    currentAudioSource.buffer = audioBuffer;
    currentAudioSource.connect(audioAnalyser);
    audioAnalyser.connect(audioContext.destination);

    // Setup lip sync data
    lipSyncData = new Uint8Array(audioAnalyser.frequencyBinCount);

    // Play audio
    currentAudioSource.start(0);

    // Handle audio end
    currentAudioSource.onended = () => {
      isSpeaking = false;
      mouthState.lipSyncEnabled = false;
      mouthState.currentValue = 0;
      mouthState.targetValue = 0;
      currentAudioSource = null;
      
      // Notify animation system that speaking ended
      if (animationSystem) {
        animationSystem.setSpeaking(false);
      }
    };

  } catch (error) {
    console.error('Error playing audio:', error);
    isSpeaking = false;
    mouthState.lipSyncEnabled = false;
    
    if (animationSystem) {
      animationSystem.setSpeaking(false);
    }
  }
}

// ============================================================================
// VRM Model and Animation Loading
// ============================================================================

function loadModelAndAnimations() {
  console.log('Loading VRM model...');

  vrmLoader.load(
    '/Kasukabe_Tsumugi_BB.ver.0.0.1.vrm',
    async (gltf) => {
      currentVrm = gltf.userData.vrm;

      currentVrm.scene.rotation.y = Math.PI;
      
      // Move character to left and up
      currentVrm.scene.position.set(-0.2, 0.3, 0); // Left (-0.5) and Up (0.2)

      VRMUtils.removeUnnecessaryVertices(gltf.scene);
      VRMUtils.removeUnnecessaryJoints(gltf.scene);

      scene.add(currentVrm.scene);

      mixer = new THREE.AnimationMixer(currentVrm.scene);

      try {
        const animationPaths = await loadAnimationManifest();
        animationClips = await loadAllAnimationClips(animationPaths);

        if (!animationClips.length) {
          console.error('No valid VRMA clips found');
          return;
        }

        // Build animation map
        animationClips.forEach(clip => {
          const name = clip.name.replace('.vrma', '');
          animationMap.set(name.toLowerCase(), clip);
        });

        // Initialize animation system
        animationSystem = new AnimationSystem(mixer, animationMap, animationClips);
        animationSystem.start();
        
        console.log(`Loaded ${animationClips.length} animations`);
      } catch (error) {
        console.error('Failed to load animations:', error);
      }
    },
    undefined,
    (error) => {
      console.error('Failed to load VRM:', error);
    },
  );
}

async function loadAnimationManifest() {
  console.log('Loading animation manifest...');

  const response = await fetch('/vrma-list.json', { cache: 'no-store' });
  if (!response.ok) {
    throw new Error('vrma-list.json not found');
  }

  const fileNames = await response.json();
  if (!Array.isArray(fileNames)) {
    throw new Error('vrma-list.json format is invalid');
  }

  return fileNames
    .filter((name) => typeof name === 'string' && name.toLowerCase().endsWith('.vrma'))
    .map((name) => '/' + name.split('/').map((part) => encodeURIComponent(part)).join('/'));
}

async function loadAllAnimationClips(animationPaths) {
  const clips = [];

  for (const path of animationPaths) {
    console.log(`Loading ${decodeURIComponent(path.slice(1))}...`);
    const clip = await loadSingleAnimationClip(path);
    if (clip) clips.push(clip);
  }

  return clips;
}

function loadSingleAnimationClip(path) {
  return new Promise((resolve, reject) => {
    vrmaLoader.load(
      path,
      (gltf) => {
        const vrmAnimations = gltf.userData.vrmAnimations;
        if (!vrmAnimations?.length) {
          resolve(null);
          return;
        }

        const clip = createVRMAnimationClip(vrmAnimations[0], currentVrm);
        clip.name = decodeURIComponent(path.slice(1));
        resolve(clip);
      },
      undefined,
      reject,
    );
  });
}

// ============================================================================
// Expression and Mouth Control
// ============================================================================

function safeSetExpression(expressionManager, key, value) {
  try {
    expressionManager.setValue(key, value);
  } catch {
    // Ignore missing expression presets
  }
}

function applyStaticExpression(expressionManager) {
  for (const key of staticExpressionKeys) {
    safeSetExpression(expressionManager, key, 0);
  }
  safeSetExpression(expressionManager, selectedExpression, 1);
}

function updateMouth(expressionManager, deltaTime) {
  if (!mouthState.lipSyncEnabled) {
    // Reset mouth when not speaking
    for (const key of mouthKeys) safeSetExpression(expressionManager, key, 0);
    return;
  }

  // Lip sync based on audio analysis - subtle mouth movement
  if (audioAnalyser && lipSyncData) {
    audioAnalyser.getByteFrequencyData(lipSyncData);

    // Calculate average volume
    let sum = 0;
    for (let i = 0; i < lipSyncData.length; i++) {
      sum += lipSyncData[i];
    }
    const average = sum / lipSyncData.length;

    // Normalize to 0-1 range with reduced intensity
    const volume = Math.min(0.6, (average / 150)); // Reduced sensitivity and max
    
    // Use subtle mouth movements
    let mouthWeights = {
      'aa': volume * 0.4,           // Reduced - subtle open mouth
      'oh': volume * 0.3,           // Reduced - rounded
      'ee': volume * 0.2,           // Reduced - slight
      'ih': volume * 0.2,           // Reduced - slight
      'ou': volume * 0.25,          // Reduced - rounded
    };

    // Apply smoothing
    for (const key of mouthKeys) {
      const targetValue = Math.min(0.6, mouthWeights[key] || 0); // Cap at 0.6
      const currentValue = expressionManager.getValue(key) || 0;
      const smoothed = THREE.MathUtils.lerp(currentValue, targetValue, deltaTime * 20);
      safeSetExpression(expressionManager, key, smoothed);
    }
  }
}

function updateBlink(expressionManager, deltaTime) {
  if (forceBlink || (!blinkState.inBlink && elapsed >= blinkState.nextBlinkAt)) {
    forceBlink = false;
    blinkState.inBlink = true;
    blinkState.progress = 0;
    blinkState.duration = 0.1 + Math.random() * 0.08;
  }

  if (!blinkState.inBlink) {
    safeSetExpression(expressionManager, 'blink', 0);
    return;
  }

  blinkState.progress += deltaTime / blinkState.duration;
  const t = Math.min(1, blinkState.progress);
  const blinkValue = t < 0.5 ? t * 2 : (1 - t) * 2;
  safeSetExpression(expressionManager, 'blink', blinkValue);

  if (t >= 1) {
    blinkState.inBlink = false;
    safeSetExpression(expressionManager, 'blink', 0);
    blinkState.nextBlinkAt = elapsed + 1.8 + Math.random() * 2.8;
  }
}

// ============================================================================
// Animation Loop
// ============================================================================

function animate() {
  requestAnimationFrame(animate);

  const deltaTime = clock.getDelta();
  elapsed += deltaTime;

  // Update animation system
  if (animationSystem) {
    animationSystem.update(deltaTime);
  }

  if (currentVrm?.expressionManager) {
    applyStaticExpression(currentVrm.expressionManager);
    updateMouth(currentVrm.expressionManager, deltaTime);
    updateBlink(currentVrm.expressionManager, deltaTime);
  }

  if (currentVrm) currentVrm.update(deltaTime);

  renderer.render(scene, camera);
}
animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});
