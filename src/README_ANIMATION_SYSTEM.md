# Animation System Module

## Overview

The `animationSystem.js` module provides a modular, probability-based animation system for VRM characters. It manages natural idle animations with weighted random selection to create lifelike character behavior.

## Features

- **Weighted Probability System**: Different animations have different chances of playing
- **Natural Timing**: Random delays between animations (3-8 seconds)
- **Smart Pausing**: Automatically pauses during speech or backend-triggered actions
- **Fuzzy Matching**: Flexible animation name matching
- **Smooth Transitions**: Fade in/out between animations

## Usage

### Basic Setup

```javascript
import { AnimationSystem } from './animationSystem.js';

// After loading VRM and animations
const animationSystem = new AnimationSystem(mixer, animationMap, animationClips);
animationSystem.start();
```

### In Animation Loop

```javascript
function animate() {
  const deltaTime = clock.getDelta();
  
  // Update animation system
  animationSystem.update(deltaTime);
  
  // ... rest of your animation loop
}
```

### Playing Backend Actions

```javascript
// When backend sends an action
animationSystem.playAction('Happy Idle');
```

### Managing Speaking State

```javascript
// When character starts speaking
animationSystem.setSpeaking(true);

// When character stops speaking
animationSystem.setSpeaking(false);
```

## Configuration

### Animation Weights

Edit the `IDLE_ANIMATION_WEIGHTS` object in `animationSystem.js`:

```javascript
const IDLE_ANIMATION_WEIGHTS = {
  'breathing idle': 50,    // 50% chance (most common)
  'happy idle': 15,        // 15% chance
  'look around': 20,       // 20% chance
  'weight shift': 10,      // 10% chance
  'arm stretching': 5      // 5% chance (rare)
};
```

**Higher values = more likely to play**

### Timing Configuration

Edit the delay constants:

```javascript
const IDLE_ANIMATION_MIN_DELAY = 3;  // Minimum 3 seconds
const IDLE_ANIMATION_MAX_DELAY = 8;  // Maximum 8 seconds
```

## API Reference

### Class: `AnimationSystem`

#### Constructor

```javascript
new AnimationSystem(mixer, animationMap, animationClips)
```

**Parameters:**
- `mixer` - THREE.AnimationMixer instance
- `animationMap` - Map of animation names to clips
- `animationClips` - Array of all animation clips

#### Methods

##### `start()`
Starts the natural idle animation system.

```javascript
animationSystem.start();
```

##### `stop()`
Stops the idle animation system and clears timers.

```javascript
animationSystem.stop();
```

##### `playAction(actionName)`
Plays a specific animation (triggered by backend).

```javascript
animationSystem.playAction('Wave');
```

**Parameters:**
- `actionName` (string) - Name of the animation to play

##### `setSpeaking(speaking)`
Sets the speaking state to pause/resume idle animations.

```javascript
animationSystem.setSpeaking(true);  // Pause idle animations
animationSystem.setSpeaking(false); // Resume idle animations
```

**Parameters:**
- `speaking` (boolean) - Whether character is currently speaking

##### `update(deltaTime)`
Updates the animation mixer. Call this in your animation loop.

```javascript
animationSystem.update(deltaTime);
```

**Parameters:**
- `deltaTime` (number) - Time since last frame in seconds

##### `getCurrentAction()`
Returns the currently playing animation action.

```javascript
const currentAction = animationSystem.getCurrentAction();
```

**Returns:** THREE.AnimationAction or null

## How It Works

### 1. Weighted Random Selection

The system uses a weighted random algorithm:

```
Total Weight = 50 + 15 + 20 + 10 + 5 = 100
Random Number = 0-100

0-50:   Breathing Idle (50%)
51-65:  Happy Idle (15%)
66-85:  Look Around (20%)
86-95:  Weight Shift (10%)
96-100: Arm Stretching (5%)
```

### 2. Animation Scheduling

```
[Breathing Idle plays] → Wait 3-8 seconds → [Random animation] → Wait 3-8 seconds → [Random animation] → ...
```

### 3. Smart Pausing

- **During Speech**: Idle animations pause, lip sync takes over
- **During Actions**: Idle animations pause, action plays, then returns to breathing idle
- **Normal State**: Random idle animations play continuously

### 4. Fuzzy Matching

Animation names are matched flexibly:

```javascript
'happy' → matches 'Happy Idle.vrma'
'wave' → matches 'Arm Stretching.vrma' (if renamed)
'breathing' → matches 'Breathing Idle.vrma'
```

## Example Integration

```javascript
import { AnimationSystem } from './animationSystem.js';

let animationSystem = null;

// After loading VRM model
async function loadVRM() {
  // ... load VRM ...
  
  mixer = new THREE.AnimationMixer(vrm.scene);
  
  // Load animations
  const clips = await loadAnimations();
  const animMap = new Map();
  clips.forEach(clip => {
    animMap.set(clip.name.toLowerCase(), clip);
  });
  
  // Initialize animation system
  animationSystem = new AnimationSystem(mixer, animMap, clips);
  animationSystem.start();
}

// In animation loop
function animate() {
  const deltaTime = clock.getDelta();
  
  if (animationSystem) {
    animationSystem.update(deltaTime);
  }
  
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

// Handle backend response
function handleAgentResponse(data) {
  if (data.actions && data.actions.length > 0) {
    animationSystem.playAction(data.actions[0]);
  }
  
  if (data.audio) {
    animationSystem.setSpeaking(true);
    playAudio(data.audio).then(() => {
      animationSystem.setSpeaking(false);
    });
  }
}
```

## Customization Examples

### Make Character More Active

```javascript
const IDLE_ANIMATION_MIN_DELAY = 2;  // Shorter delays
const IDLE_ANIMATION_MAX_DELAY = 5;
```

### Make Character More Calm

```javascript
const IDLE_ANIMATION_MIN_DELAY = 5;  // Longer delays
const IDLE_ANIMATION_MAX_DELAY = 12;
```

### Favor Specific Animations

```javascript
const IDLE_ANIMATION_WEIGHTS = {
  'breathing idle': 30,    // Less breathing
  'happy idle': 40,        // More happy!
  'look around': 20,
  'weight shift': 5,
  'arm stretching': 5
};
```

### Add New Animations

1. Add `.vrma` file to `/public/` folder
2. Run `npm run gen:vrma-list`
3. Add to weights:

```javascript
const IDLE_ANIMATION_WEIGHTS = {
  'breathing idle': 50,
  'happy idle': 15,
  'look around': 20,
  'weight shift': 10,
  'arm stretching': 5,
  'thinking': 10,        // New animation
  'waving': 5            // New animation
};
```

## Troubleshooting

### Animations not playing
- Check console for "Starting natural idle animation system" message
- Verify `animationSystem.start()` is called after loading animations
- Ensure animation names in weights match actual file names

### T-pose appearing
- Make sure `animationSystem.update(deltaTime)` is called in animation loop
- Verify animations are set to `LoopOnce` mode
- Check that idle animations return to breathing idle after finishing

### Animations playing too fast/slow
- Adjust `IDLE_ANIMATION_MIN_DELAY` and `IDLE_ANIMATION_MAX_DELAY`
- Check that `deltaTime` is being calculated correctly

### Same animation repeating
- Verify weights are set correctly
- Check that multiple animations are loaded
- Ensure `selectRandomIdleAnimation()` is being called

## Performance

- **Memory**: Minimal overhead, only stores references
- **CPU**: Lightweight random selection and timer management
- **Animation Updates**: Handled by THREE.js AnimationMixer

## License

MIT
