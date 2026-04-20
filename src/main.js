import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from '@pixiv/three-vrm';
import {
  VRMAnimationLoaderPlugin,
  createVRMAnimationClip,
} from '@pixiv/three-vrm-animation';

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
let currentAction = null;
let animationClips = [];
let animationMap = new Map();
let currentClipIndex = -1;
let selectedExpression = 'neutral';
let forceBlink = false;
let elapsed = 0;

// WebSocket state
let ws = null;
let isRecording = false;
let mediaRecorder = null;
let audioChunks = [];
let reconnectAttempts = 0;
const MAX_RECONNECT_ATTEMPTS = 5;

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

// Auto-connect on page load
setTimeout(() => {
  connectWebSocket();
}, 1000);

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
  const userId = 'vrm_user_' + Date.now();
  const sessionId = 'vrm_session_' + Date.now();

  const fullUrl = `${WS_URL}?user_id=${userId}&session_id=${sessionId}`;

  console.log('Connecting to WebSocket:', fullUrl);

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
    
    // Auto-reconnect
    if (reconnectAttempts < MAX_RECONNECT_ATTEMPTS) {
      reconnectAttempts++;
      console.log(`Reconnecting... (${reconnectAttempts}/${MAX_RECONNECT_ATTEMPTS})`);
      setTimeout(connectWebSocket, 2000);
    }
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
    
    let mimeType = 'audio/webm;codecs=opus';
    if (!MediaRecorder.isTypeSupported(mimeType)) {
      mimeType = 'audio/webm';
    }
    if (!MediaRecorder.isTypeSupported(mimeType)) {
      mimeType = 'audio/ogg;codecs=opus';
    }
    
    mediaRecorder = new MediaRecorder(stream, {
      mimeType: mimeType,
      audioBitsPerSecond: 128000
    });

    mediaRecorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        audioChunks.push(event.data);
      }
    };

    mediaRecorder.onstop = async () => {
      stream.getTracks().forEach(track => track.stop());
      
      if (audioChunks.length > 0) {
        const audioBlob = new Blob(audioChunks, { type: mimeType });
        
        if (audioBlob.size > 1000) {
          await sendAudioMessage(audioBlob);
        }
      }
      
      audioChunks = [];
      mediaRecorder = null;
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

async function sendAudioMessage(audioBlob) {
  const reader = new FileReader();
  reader.onload = () => {
    const base64Audio = reader.result.split(',')[1];
    
    const message = {
      type: 'audio',
      content: base64Audio
    };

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
    playAnimationByName(actionName);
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
    };

  } catch (error) {
    console.error('Error playing audio:', error);
    isSpeaking = false;
    mouthState.lipSyncEnabled = false;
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

      VRMUtils.removeUnnecessaryVertices(gltf.scene);
      VRMUtils.removeUnnecessaryJoints(gltf.scene);

      scene.add(currentVrm.scene);

      mixer = new THREE.AnimationMixer(currentVrm.scene);
      
      // Remove the finished event listener that was causing T-pose
      // We'll handle looping animations differently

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

        // Start with idle animation in loop mode
        playIdleAnimation();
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
// Animation Control
// ============================================================================

function playIdleAnimation() {
  if (!mixer || !animationMap.size) return;

  const idleClip = animationMap.get('breathing idle') || animationClips[0];
  if (!idleClip) return;

  const idleAction = mixer.clipAction(idleClip);
  idleAction.reset();
  idleAction.enabled = true;
  idleAction.setLoop(THREE.LoopRepeat, Infinity); // Loop forever
  idleAction.play();

  currentAction = idleAction;
  console.log('Playing idle animation (looping)');
}

function playAnimationByName(actionName) {
  if (!mixer || !animationMap.size) return;

  // Normalize action name
  const normalizedName = actionName.toLowerCase().trim();
  
  // Try exact match first
  let clip = animationMap.get(normalizedName);
  
  // Try partial match if exact match fails
  if (!clip) {
    for (const [key, value] of animationMap.entries()) {
      if (key.includes(normalizedName) || normalizedName.includes(key)) {
        clip = value;
        break;
      }
    }
  }

  // Fallback to idle if not found
  if (!clip) {
    console.warn(`Animation "${actionName}" not found, using idle`);
    playIdleAnimation();
    return;
  }

  // Check if this is the idle animation
  const isIdleAnimation = clip.name.toLowerCase().includes('idle') || 
                          clip.name.toLowerCase().includes('breathing');

  const nextAction = mixer.clipAction(clip);
  nextAction.reset();
  nextAction.enabled = true;
  
  if (isIdleAnimation) {
    // Idle animations loop forever
    nextAction.setLoop(THREE.LoopRepeat, Infinity);
  } else {
    // Action animations play once then return to idle
    nextAction.setLoop(THREE.LoopOnce, 1);
    nextAction.clampWhenFinished = true;
    
    // Set up event listener to return to idle when done
    const onFinished = () => {
      mixer.removeEventListener('finished', onFinished);
      playIdleAnimation();
    };
    mixer.addEventListener('finished', onFinished);
  }

  if (currentAction && currentAction !== nextAction) {
    currentAction.fadeOut(0.3);
  }

  nextAction.fadeIn(0.3);
  nextAction.play();

  currentAction = nextAction;
  console.log(`Playing: ${clip.name}`);
}

function pickNextClipIndex() {
  if (animationClips.length <= 1) return 0;

  let nextIndex = Math.floor(Math.random() * animationClips.length);
  while (nextIndex === currentClipIndex) {
    nextIndex = Math.floor(Math.random() * animationClips.length);
  }
  return nextIndex;
}

function playNextRandomClip() {
  if (!mixer || !animationClips.length) return;

  const nextIndex = pickNextClipIndex();
  const nextClip = animationClips[nextIndex];
  const nextAction = mixer.clipAction(nextClip);

  nextAction.reset();
  nextAction.enabled = true;
  nextAction.setLoop(THREE.LoopOnce, 1);
  nextAction.clampWhenFinished = true;

  if (currentAction && currentAction !== nextAction) {
    currentAction.fadeOut(0.2);
  }

  nextAction.fadeIn(0.2);
  nextAction.play();

  currentAction = nextAction;
  currentClipIndex = nextIndex;
}

function maybeSpeak() {
  if (!speechEnabled || !('speechSynthesis' in window)) return;

  clipsUntilSpeech -= 1;
  if (clipsUntilSpeech > 0) return;

  clipsUntilSpeech = 2 + Math.floor(Math.random() * 3);

  if (window.speechSynthesis.speaking) {
    window.speechSynthesis.cancel();
  }

  const phrase = speechPhrases[Math.floor(Math.random() * speechPhrases.length)];
  const utterance = new SpeechSynthesisUtterance(phrase);
  utterance.rate = 0.98;
  utterance.pitch = 1.08;
  utterance.volume = 1;
  window.speechSynthesis.speak(utterance);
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

  // Lip sync based on audio analysis
  if (audioAnalyser && lipSyncData) {
    audioAnalyser.getByteFrequencyData(lipSyncData);

    // Calculate average volume
    let sum = 0;
    for (let i = 0; i < lipSyncData.length; i++) {
      sum += lipSyncData[i];
    }
    const average = sum / lipSyncData.length;

    // Calculate pitch-based mouth shape
    // Low frequencies -> 'oh', 'ou'
    // Mid frequencies -> 'aa'
    // High frequencies -> 'ee', 'ih'
    
    const lowFreq = lipSyncData.slice(0, 5).reduce((a, b) => a + b, 0) / 5;
    const midFreq = lipSyncData.slice(5, 15).reduce((a, b) => a + b, 0) / 10;
    const highFreq = lipSyncData.slice(15, 30).reduce((a, b) => a + b, 0) / 15;

    // Normalize to 0-1 range
    const volume = Math.min(1, average / 128);
    
    // Determine dominant mouth shape based on frequency content
    let mouthWeights = {
      'aa': midFreq / 128 * volume,
      'ee': highFreq / 128 * volume * 0.8,
      'ih': highFreq / 128 * volume * 0.6,
      'oh': lowFreq / 128 * volume * 0.7,
      'ou': lowFreq / 128 * volume * 0.5,
    };

    // Apply smoothing
    for (const key of mouthKeys) {
      const targetValue = mouthWeights[key] || 0;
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

  if (mixer) mixer.update(deltaTime);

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
