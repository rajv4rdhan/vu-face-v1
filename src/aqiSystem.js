/**
 * AQI System - Fetches air quality data and updates background color
 */

const AQI_API_URL = 'https://api.waqi.info/feed/jalandhar/?token=965c87380f5700d80afc2e333796c9261c9ccd10';
const UPDATE_INTERVAL = 5 * 60 * 1000; // 5 minutes

// AQI color ranges based on standard AQI categories
const AQI_COLORS = {
  good: { min: 0, max: 50, color: 0x00e400, name: 'Good' },              // Green
  moderate: { min: 51, max: 100, color: 0xffff00, name: 'Moderate' },    // Yellow
  unhealthySensitive: { min: 101, max: 150, color: 0xff7e00, name: 'Unhealthy for Sensitive Groups' }, // Orange
  unhealthy: { min: 151, max: 200, color: 0xff0000, name: 'Unhealthy' }, // Red
  veryUnhealthy: { min: 201, max: 300, color: 0x8f3f97, name: 'Very Unhealthy' }, // Purple
  hazardous: { min: 301, max: 500, color: 0x7e0023, name: 'Hazardous' }  // Maroon
};

export class AQISystem {
  constructor(scene) {
    this.scene = scene;
    this.currentAQI = null;
    this.currentPM25 = null;
    this.currentCategory = null;
    this.updateTimer = null;
    this.isUpdating = false;
    this.displayElement = null;
  }

  /**
   * Start the AQI monitoring system
   */
  start() {
    console.log('Starting AQI monitoring system');
    
    // Create display element
    this.createDisplayElement();
    
    // Fetch immediately
    this.fetchAQI();
    
    // Set up periodic updates
    this.updateTimer = setInterval(() => {
      this.fetchAQI();
    }, UPDATE_INTERVAL);
  }

  /**
   * Create display element for AQI info
   */
  createDisplayElement() {
    this.displayElement = document.createElement('div');
    this.displayElement.id = 'aqi-display';
    this.displayElement.style.cssText = `
      position: fixed;
      top: 20px;
      left: 80px;
      background: rgba(255, 255, 255, 0.9);
      padding: 8px 12px;
      border-radius: 8px;
      font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
      box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
      z-index: 100;
      min-width: 120px;
    `;
    this.displayElement.innerHTML = `
      <div style="font-size: 9px; color: #999; margin-bottom: 4px; font-weight: 600; letter-spacing: 0.5px;">AIR QUALITY</div>
      <div style="display: flex; gap: 12px; align-items: center;">
        <div>
          <div style="font-size: 20px; font-weight: bold; color: #333; line-height: 1;" id="aqi-value">--</div>
          <div style="font-size: 8px; color: #999; margin-top: 1px;">AQI</div>
        </div>
        <div>
          <div style="font-size: 16px; font-weight: bold; color: #666; line-height: 1;" id="pm25-value">--</div>
          <div style="font-size: 8px; color: #999; margin-top: 1px;">PM2.5</div>
        </div>
      </div>
      <div style="font-size: 9px; color: #666; margin-top: 4px; font-weight: 500;" id="aqi-category">Loading...</div>
    `;
    document.body.appendChild(this.displayElement);
  }

  /**
   * Stop the AQI monitoring system
   */
  stop() {
    if (this.updateTimer) {
      clearInterval(this.updateTimer);
      this.updateTimer = null;
    }
    
    if (this.displayElement) {
      this.displayElement.remove();
      this.displayElement = null;
    }
  }

  /**
   * Fetch AQI data from API
   */
  async fetchAQI() {
    if (this.isUpdating) return;
    
    this.isUpdating = true;
    
    try {
      console.log('Fetching AQI data...');
      
      const response = await fetch(AQI_API_URL);
      const data = await response.json();
      
      if (data.status === 'ok' && data.data && data.data.aqi) {
        const aqi = data.data.aqi;
        const pm25 = data.data.iaqi?.pm25?.v || null;
        const city = data.data.city?.name || 'Unknown';
        const time = data.data.time?.s || 'Unknown';
        
        this.currentAQI = aqi;
        this.currentPM25 = pm25;
        this.updateBackgroundColor(aqi);
        this.updateDisplay(aqi, pm25, time);
        
        console.log(`AQI Update: ${aqi} (${this.currentCategory}), PM2.5: ${pm25} - ${city} at ${time}`);
      } else {
        console.error('Invalid AQI data received:', data);
        this.updateDisplay(null, null, null);
      }
    } catch (error) {
      console.error('Error fetching AQI data:', error);
      this.updateDisplay(null, null, null);
    } finally {
      this.isUpdating = false;
    }
  }

  /**
   * Get AQI category based on value
   */
  getAQICategory(aqi) {
    for (const [key, range] of Object.entries(AQI_COLORS)) {
      if (aqi >= range.min && aqi <= range.max) {
        return { key, ...range };
      }
    }
    return AQI_COLORS.hazardous; // Default to hazardous if out of range
  }

  /**
   * Update background color based on AQI
   */
  updateBackgroundColor(aqi) {
    const category = this.getAQICategory(aqi);
    this.currentCategory = category.name;
    
    // Lighten the color for better visibility (mix with white)
    const baseColor = category.color;
    const lightColor = this.lightenColor(baseColor, 0.7); // 70% lighter
    
    this.scene.background.setHex(lightColor);
    
    console.log(`Background updated: AQI ${aqi} - ${category.name} (Color: #${lightColor.toString(16).padStart(6, '0')})`);
  }

  /**
   * Update display element with current data
   */
  updateDisplay(aqi, pm25, time) {
    if (!this.displayElement) return;
    
    const aqiValueEl = document.getElementById('aqi-value');
    const pm25ValueEl = document.getElementById('pm25-value');
    const categoryEl = document.getElementById('aqi-category');
    
    if (aqi !== null) {
      aqiValueEl.textContent = aqi;
      
      // Color code the AQI value
      const category = this.getAQICategory(aqi);
      aqiValueEl.style.color = `#${category.color.toString(16).padStart(6, '0')}`;
      
      categoryEl.textContent = category.name;
    } else {
      aqiValueEl.textContent = '--';
      aqiValueEl.style.color = '#333';
      categoryEl.textContent = 'Unable to fetch';
    }
    
    if (pm25 !== null) {
      pm25ValueEl.textContent = pm25;
    } else {
      pm25ValueEl.textContent = '--';
    }
  }

  /**
   * Lighten a color by mixing with white
   */
  lightenColor(color, amount) {
    const r = (color >> 16) & 0xff;
    const g = (color >> 8) & 0xff;
    const b = color & 0xff;
    
    const newR = Math.round(r + (255 - r) * amount);
    const newG = Math.round(g + (255 - g) * amount);
    const newB = Math.round(b + (255 - b) * amount);
    
    return (newR << 16) | (newG << 8) | newB;
  }

  /**
   * Get current AQI value
   */
  getCurrentAQI() {
    return this.currentAQI;
  }

  /**
   * Get current PM2.5 value
   */
  getCurrentPM25() {
    return this.currentPM25;
  }

  /**
   * Get current AQI category
   */
  getCurrentCategory() {
    return this.currentCategory;
  }

  /**
   * Manual refresh
   */
  refresh() {
    this.fetchAQI();
  }
}

/**
 * Export AQI color configuration for external use
 */
export const AQIConfig = {
  colors: AQI_COLORS,
  updateInterval: UPDATE_INTERVAL,
  apiUrl: AQI_API_URL
};
