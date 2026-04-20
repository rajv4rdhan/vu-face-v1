# AQI System Module

## Overview

The `aqiSystem.js` module fetches real-time Air Quality Index (AQI) data from the World Air Quality Index API and dynamically changes the background color based on air quality levels.

## Features

- **Real-time AQI Data**: Fetches current air quality from Jalandhar, India
- **Automatic Updates**: Refreshes every 30 minutes
- **Color-coded Background**: Changes scene background based on AQI levels
- **Standard AQI Categories**: Follows EPA air quality standards
- **Lightened Colors**: Uses pastel versions for better visibility

## AQI Categories & Colors

| Category | AQI Range | Color | Hex Code | Health Implications |
|----------|-----------|-------|----------|---------------------|
| Good | 0-50 | Green | #00e400 | Air quality is satisfactory |
| Moderate | 51-100 | Yellow | #ffff00 | Acceptable for most people |
| Unhealthy for Sensitive Groups | 101-150 | Orange | #ff7e00 | Sensitive groups may experience effects |
| Unhealthy | 151-200 | Red | #ff0000 | Everyone may begin to experience effects |
| Very Unhealthy | 201-300 | Purple | #8f3f97 | Health alert: everyone may experience serious effects |
| Hazardous | 301-500 | Maroon | #7e0023 | Health warnings of emergency conditions |

## Usage

### Basic Setup

```javascript
import { AQISystem } from './aqiSystem.js';

// After creating THREE.Scene
const aqiSystem = new AQISystem(scene);
aqiSystem.start();
```

### Manual Refresh

```javascript
// Force immediate update
aqiSystem.refresh();
```

### Get Current Data

```javascript
// Get current AQI value
const aqi = aqiSystem.getCurrentAQI();
console.log('Current AQI:', aqi);

// Get current category
const category = aqiSystem.getCurrentCategory();
console.log('Air Quality:', category);
```

### Stop Updates

```javascript
// Stop automatic updates
aqiSystem.stop();
```

## Configuration

### Change Location

Edit the API URL in `aqiSystem.js`:

```javascript
const AQI_API_URL = 'https://api.waqi.info/feed/delhi/?token=YOUR_TOKEN';
```

Available cities:
- `jalandhar` - Jalandhar, India
- `delhi` - Delhi, India
- `mumbai` - Mumbai, India
- `bangalore` - Bangalore, India
- Or use coordinates: `geo:28.6;77.2/?token=YOUR_TOKEN`

### Change Update Interval

```javascript
const UPDATE_INTERVAL = 15 * 60 * 1000; // 15 minutes
```

### Adjust Color Lightness

Modify the `lightenColor` amount (0.0 = original, 1.0 = white):

```javascript
const lightColor = this.lightenColor(baseColor, 0.5); // 50% lighter
```

## API Reference

### Class: `AQISystem`

#### Constructor

```javascript
new AQISystem(scene)
```

**Parameters:**
- `scene` - THREE.Scene instance to update background color

#### Methods

##### `start()`
Starts the AQI monitoring system with automatic updates.

```javascript
aqiSystem.start();
```

##### `stop()`
Stops automatic updates and clears timers.

```javascript
aqiSystem.stop();
```

##### `fetchAQI()`
Manually fetches AQI data from the API.

```javascript
await aqiSystem.fetchAQI();
```

##### `refresh()`
Alias for `fetchAQI()` - forces immediate update.

```javascript
aqiSystem.refresh();
```

##### `getCurrentAQI()`
Returns the current AQI value.

```javascript
const aqi = aqiSystem.getCurrentAQI();
// Returns: number (e.g., 112)
```

##### `getCurrentCategory()`
Returns the current AQI category name.

```javascript
const category = aqiSystem.getCurrentCategory();
// Returns: string (e.g., "Unhealthy for Sensitive Groups")
```

##### `getAQICategory(aqi)`
Gets category information for a specific AQI value.

```javascript
const category = aqiSystem.getAQICategory(150);
// Returns: { key, min, max, color, name }
```

## How It Works

### 1. Data Fetching

```
Start → Fetch AQI API → Parse JSON → Extract AQI value → Update background
  ↓
Wait 30 minutes
  ↓
Repeat...
```

### 2. Color Calculation

```javascript
// Example: AQI = 112 (Unhealthy for Sensitive Groups)
Base Color: #ff7e00 (Orange)
  ↓
Lighten by 70%
  ↓
Final Color: #ffd699 (Light Orange)
```

### 3. Background Update

The system updates the THREE.js scene background color:

```javascript
scene.background.setHex(lightColor);
```

## API Response Format

```json
{
  "status": "ok",
  "data": {
    "aqi": 112,
    "city": {
      "name": "Civil Line, Jalandhar, India"
    },
    "time": {
      "s": "2026-04-21 03:00:00"
    },
    "dominentpol": "pm25"
  }
}
```

## Example Integration

```javascript
import { AQISystem } from './aqiSystem.js';

// Initialize scene
const scene = new THREE.Scene();

// Initialize AQI system
const aqiSystem = new AQISystem(scene);
aqiSystem.start();

// Display AQI in UI (optional)
setInterval(() => {
  const aqi = aqiSystem.getCurrentAQI();
  const category = aqiSystem.getCurrentCategory();
  
  if (aqi !== null) {
    console.log(`AQI: ${aqi} - ${category}`);
    // Update UI element
    document.getElementById('aqi-display').textContent = `AQI: ${aqi}`;
  }
}, 1000);
```

## Error Handling

The system handles errors gracefully:

```javascript
try {
  await aqiSystem.fetchAQI();
} catch (error) {
  console.error('AQI fetch failed:', error);
  // Background color remains unchanged
}
```

## Customization Examples

### Use Original Colors (No Lightening)

```javascript
updateBackgroundColor(aqi) {
  const category = this.getAQICategory(aqi);
  this.scene.background.setHex(category.color); // Direct color
}
```

### Add Custom AQI Ranges

```javascript
const AQI_COLORS = {
  excellent: { min: 0, max: 25, color: 0x00ff00, name: 'Excellent' },
  good: { min: 26, max: 50, color: 0x00e400, name: 'Good' },
  // ... rest of categories
};
```

### Display AQI on Screen

```html
<div id="aqi-info" style="position: absolute; top: 20px; right: 20px;">
  <div id="aqi-value">AQI: --</div>
  <div id="aqi-category">--</div>
</div>
```

```javascript
setInterval(() => {
  const aqi = aqiSystem.getCurrentAQI();
  const category = aqiSystem.getCurrentCategory();
  
  if (aqi !== null) {
    document.getElementById('aqi-value').textContent = `AQI: ${aqi}`;
    document.getElementById('aqi-category').textContent = category;
  }
}, 1000);
```

## Troubleshooting

### Background not changing
- Check browser console for API errors
- Verify API token is valid
- Check network connectivity
- Ensure `aqiSystem.start()` is called

### Wrong colors
- Verify AQI value is being fetched correctly
- Check `lightenColor` amount (0.7 = 70% lighter)
- Ensure color ranges in `AQI_COLORS` are correct

### Updates not happening
- Check `UPDATE_INTERVAL` is set correctly
- Verify timer is not being cleared elsewhere
- Check browser console for errors

### API rate limiting
- Default update interval is 30 minutes (safe)
- Don't set interval below 10 minutes
- API allows ~1000 requests per day

## Performance

- **Network**: Single API call every 30 minutes (~2KB)
- **Memory**: Minimal overhead
- **CPU**: Negligible (color calculation only)

## Credits

- **API**: [World Air Quality Index Project](https://waqi.info/)
- **Data Source**: CPCB - India Central Pollution Control Board

## License

MIT
