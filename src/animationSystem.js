import * as THREE from 'three';

/**
 * Animation System - Manages natural idle animations with weighted probabilities
 */

// Animation probability weights (higher = more likely to play)
const IDLE_ANIMATION_WEIGHTS = {
  'breathing idle': 50,    // Most common - natural breathing
  'happy idle': 15,        // Occasional happy expression
  'look around': 20,       // Looking around naturally
  'weight shift': 10,      // Shifting weight
  'arm stretching': 5      // Rare stretching
};

// Time range for next idle animation (in seconds)
const IDLE_ANIMATION_MIN_DELAY = 3;
const IDLE_ANIMATION_MAX_DELAY = 8;

export class AnimationSystem {
  constructor(mixer, animationMap, animationClips) {
    this.mixer = mixer;
    this.animationMap = animationMap;
    this.animationClips = animationClips;
    
    this.currentAction = null;
    this.idleAnimationTimer = null;
    this.isPlayingActionAnimation = false;
    this.isSpeaking = false;
  }

  /**
   * Weighted random selection of idle animation
   */
  selectRandomIdleAnimation() {
    const totalWeight = Object.values(IDLE_ANIMATION_WEIGHTS).reduce((a, b) => a + b, 0);
    let random = Math.random() * totalWeight;
    
    for (const [animName, weight] of Object.entries(IDLE_ANIMATION_WEIGHTS)) {
      random -= weight;
      if (random <= 0) {
        return animName;
      }
    }
    
    return 'breathing idle'; // Fallback
  }

  /**
   * Start the natural idle animation system
   */
  start() {
    console.log('Starting natural idle animation system');
    
    // Play initial breathing idle in loop mode
    this.playBreathingIdleLoop();
    
    // Schedule next random idle animation
    this.scheduleNextIdleAnimation();
  }

  /**
   * Play breathing idle in continuous loop
   */
  playBreathingIdleLoop() {
    if (!this.mixer || !this.animationMap.size) return;

    const clip = this.findAnimationClip('breathing idle');
    if (!clip) return;

    const action = this.mixer.clipAction(clip);
    action.reset();
    action.enabled = true;
    action.setLoop(THREE.LoopRepeat, Infinity); // Loop forever
    action.play();

    this.currentAction = action;
    console.log('Playing breathing idle (looping)');
  }

  /**
   * Stop the idle animation system
   */
  stop() {
    if (this.idleAnimationTimer) {
      clearTimeout(this.idleAnimationTimer);
      this.idleAnimationTimer = null;
    }
  }

  /**
   * Schedule the next idle animation
   */
  scheduleNextIdleAnimation() {
    if (this.idleAnimationTimer) {
      clearTimeout(this.idleAnimationTimer);
    }
    
    const delay = (IDLE_ANIMATION_MIN_DELAY + Math.random() * (IDLE_ANIMATION_MAX_DELAY - IDLE_ANIMATION_MIN_DELAY)) * 1000;
    
    this.idleAnimationTimer = setTimeout(() => {
      if (!this.isPlayingActionAnimation && !this.isSpeaking) {
        const nextAnimation = this.selectRandomIdleAnimation();
        
        // If it's breathing idle, just let it continue looping
        if (nextAnimation === 'breathing idle') {
          console.log('Continuing breathing idle loop');
        } else {
          // Play other animation once, then return to breathing loop
          this.playIdleAnimationOnce(nextAnimation);
        }
      }
      this.scheduleNextIdleAnimation();
    }, delay);
  }

  /**
   * Find animation clip by name (with fuzzy matching)
   */
  findAnimationClip(animationName) {
    const normalizedName = animationName.toLowerCase().trim();
    
    // Try exact match first
    let clip = this.animationMap.get(normalizedName);
    
    // Try partial match
    if (!clip) {
      for (const [key, value] of this.animationMap.entries()) {
        if (key.includes(normalizedName) || normalizedName.includes(key)) {
          clip = value;
          break;
        }
      }
    }
    
    // Fallback to breathing idle
    if (!clip) {
      clip = this.animationMap.get('breathing idle') || this.animationClips[0];
    }
    
    return clip;
  }

  /**
   * Play an idle animation once
   */
  playIdleAnimationOnce(animationName) {
    if (!this.mixer || !this.animationMap.size) return;

    const clip = this.findAnimationClip(animationName);
    if (!clip) return;

    const action = this.mixer.clipAction(clip);
    action.reset();
    action.enabled = true;
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = false;

    // Set up listener to return to breathing idle loop when done
    const onFinished = (event) => {
      if (event.action === action) {
        this.mixer.removeEventListener('finished', onFinished);
        // Return to breathing idle loop
        setTimeout(() => {
          this.playBreathingIdleLoop();
        }, 100);
      }
    };
    this.mixer.addEventListener('finished', onFinished);

    if (this.currentAction && this.currentAction !== action) {
      this.currentAction.stop();
    }

    action.play();
    this.currentAction = action;
    console.log(`Natural idle: ${clip.name}`);
  }

  /**
   * Play animation triggered by backend (actions)
   */
  playAction(actionName) {
    if (!this.mixer || !this.animationMap.size) return;

    this.isPlayingActionAnimation = true;

    const clip = this.findAnimationClip(actionName);
    
    if (!clip) {
      console.warn(`Animation "${actionName}" not found, using breathing idle`);
      this.isPlayingActionAnimation = false;
      this.playIdleAnimationOnce('breathing idle');
      return;
    }

    const nextAction = this.mixer.clipAction(clip);
    nextAction.reset();
    nextAction.enabled = true;
    nextAction.setLoop(THREE.LoopOnce, 1);
    nextAction.clampWhenFinished = false; // Don't clamp - prevents T-pose
    
    // Set up event listener to return to natural idle when done
    const onFinished = (event) => {
      if (event.action === nextAction) {
        this.mixer.removeEventListener('finished', onFinished);
        this.isPlayingActionAnimation = false;
        // Return to breathing idle loop
        setTimeout(() => {
          this.playBreathingIdleLoop();
        }, 100);
      }
    };
    this.mixer.addEventListener('finished', onFinished);

    if (this.currentAction && this.currentAction !== nextAction) {
      this.currentAction.stop();
    }

    nextAction.play();
    this.currentAction = nextAction;
    console.log(`Action: ${clip.name}`);
  }

  /**
   * Set speaking state (pauses idle animations during speech)
   */
  setSpeaking(speaking) {
    this.isSpeaking = speaking;
  }

  /**
   * Update animation mixer (call in animation loop)
   */
  update(deltaTime) {
    if (this.mixer) {
      this.mixer.update(deltaTime);
    }
  }

  /**
   * Get current action
   */
  getCurrentAction() {
    return this.currentAction;
  }
}

/**
 * Export configuration for external customization
 */
export const AnimationConfig = {
  weights: IDLE_ANIMATION_WEIGHTS,
  minDelay: IDLE_ANIMATION_MIN_DELAY,
  maxDelay: IDLE_ANIMATION_MAX_DELAY
};
