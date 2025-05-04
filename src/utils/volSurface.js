/**
 * Volatility Surface Generation and Interpolation Utilities
 */

/**
 * Generate a synthetic volatility surface
 * @param {Array} strikes - Array of strike prices
 * @param {Array} expiryDays - Array of days to expiry
 * @param {number} spot - Current spot price
 * @param {number} atmVol - At-the-money volatility level
 * @param {number} skew - Skew factor (-1 to 1)
 * @param {number} term - Term structure factor (-1 to 1)
 * @returns {Array} Array of {strike, expiry, vol} points
 */
export const generateVolatilitySurface = (
  strikes = null,
  expiryDays = null,
  spot = 100,
  atmVol = 0.20,
  skew = -0.2,
  term = 0.3
) => {
  // Generate default strikes if not provided
  if (!strikes || strikes.length === 0) {
    strikes = [];
    for (let i = 0.6; i <= 1.4; i += 0.05) {
      strikes.push(Math.round(spot * i));
    }
  }
  
  // Generate default expiries if not provided
  if (!expiryDays || expiryDays.length === 0) {
    expiryDays = [7, 30, 60, 90, 180, 270, 365];
  }
  
  const surface = [];
  
  // For each strike and expiry, calculate implied volatility
  expiryDays.forEach(days => {
    const expiry = days / 365; // Convert to years
    
    strikes.forEach(strike => {
      const moneyness = Math.log(strike / spot);
      
      // Calculate volatility with skew and term structure
      let vol = atmVol;
      
      // Apply moneyness skew (smile or skew)
      vol += skew * moneyness;
      
      // For extreme moneyness, add curvature (smile)
      vol += 0.1 * moneyness * moneyness;
      
      // Apply term structure
      if (term > 0) {
        // Upward sloping term structure
        vol *= (1 + term * Math.sqrt(expiry));
      } else {
        // Downward sloping term structure
        vol *= (1 - Math.abs(term) * (1 - Math.sqrt(expiry)));
      }
      
      // Ensure reasonable bounds for volatility
      vol = Math.max(0.05, Math.min(vol, 1.0));
      
      surface.push({
        strike,
        expiry: days,
        moneyness: strike / spot,
        logMoneyness: moneyness,
        volatility: vol
      });
    });
  });
  
  return surface;
};

/**
 * Extract actual volatility surface from option positions
 * @param {Array} positions - Option positions data
 * @returns {Array} Array of {strike, expiry, vol} points
 */
export const extractVolatilitySurface = (positions) => {
  if (!positions || positions.length === 0) {
    return [];
  }
  
  const surface = [];
  const spotPriceMap = {}; // Map product to spot price
  
  // Extract spot prices
  positions.forEach(pos => {
    if (pos.product_name && pos.underlying_price) {
      spotPriceMap[pos.product_name] = pos.underlying_price;
    }
  });
  
  // Extract implied vols from positions
  positions.forEach(pos => {
    if (pos.implied_vol || pos.iv) {
      const spotPrice = spotPriceMap[pos.product_name] || 100;
      const vol = pos.implied_vol || pos.iv;
      
      // Calculate days to expiry
      const daysToExpiry = (() => {
        if (!pos.maturity_date) return 0;
        
        try {
          const [day, month, year] = pos.maturity_date.split('/');
          const expiry = new Date(year, month - 1, day);
          const today = new Date();
          return Math.max(0, Math.ceil((expiry - today) / (1000 * 60 * 60 * 24)));
        } catch (e) {
          return 0;
        }
      })();
      
      if (daysToExpiry > 0 && pos.strike && vol > 0) {
        surface.push({
          strike: parseFloat(pos.strike),
          expiry: daysToExpiry,
          moneyness: pos.strike / spotPrice,
          logMoneyness: Math.log(pos.strike / spotPrice),
          volatility: vol,
          type: pos.derivative_type
        });
      }
    }
  });
  
  return surface;
};

/**
 * Interpolate/extrapolate a complete volatility surface from sparse data
 * @param {Array} surfacePoints - Array of {strike, expiry, vol} points
 * @param {number} spot - Current spot price
 * @returns {Array} Filled surface grid
 */
export const interpolateVolatilitySurface = (surfacePoints, spot = 100) => {
  // If no points provided, generate synthetic surface
  if (!surfacePoints || surfacePoints.length === 0) {
    return generateVolatilitySurface(null, null, spot);
  }
  
  // Extract unique strikes and expiries from data
  const strikes = Array.from(new Set(surfacePoints.map(p => p.strike))).sort((a, b) => a - b);
  const expiries = Array.from(new Set(surfacePoints.map(p => p.expiry))).sort((a, b) => a - b);
  
  // If too few strikes or expiries, add more points
  if (strikes.length < 3) {
    // Add more strikes
    const minStrike = Math.min(...strikes);
    const maxStrike = Math.max(...strikes);
    const strikePct = 0.1; // 10% steps
    
    for (let i = 0.5; i <= 1.5; i += strikePct) {
      const strike = Math.round(spot * i);
      if (strike < minStrike || strike > maxStrike) {
        strikes.push(strike);
      }
    }
    
    strikes.sort((a, b) => a - b);
  }
  
  if (expiries.length < 3) {
    // Add more expiries
    const defaultExpiries = [7, 30, 60, 90, 180, 270, 365];
    defaultExpiries.forEach(exp => {
      if (!expiries.includes(exp)) {
        expiries.push(exp);
      }
    });
    
    expiries.sort((a, b) => a - b);
  }
  
  // Create a map for quick lookup of existing points
  const pointMap = {};
  surfacePoints.forEach(p => {
    pointMap[`${p.strike}_${p.expiry}`] = p.volatility;
  });
  
  // Function to get nearest points for interpolation
  const getNearestPoints = (strike, expiry) => {
    // Find nearest strikes
    const lowerStrikes = strikes.filter(s => s <= strike);
    const higherStrikes = strikes.filter(s => s >= strike);
    
    const lowerStrike = lowerStrikes.length > 0 ? Math.max(...lowerStrikes) : strikes[0];
    const higherStrike = higherStrikes.length > 0 ? Math.min(...higherStrikes) : strikes[strikes.length - 1];
    
    // Find nearest expiries
    const lowerExpiries = expiries.filter(e => e <= expiry);
    const higherExpiries = expiries.filter(e => e >= expiry);
    
    const lowerExpiry = lowerExpiries.length > 0 ? Math.max(...lowerExpiries) : expiries[0];
    const higherExpiry = higherExpiries.length > 0 ? Math.min(...higherExpiries) : expiries[expiries.length - 1];
    
    return {
      lowerStrike,
      higherStrike,
      lowerExpiry,
      higherExpiry
    };
  };
  
  // Helper to get volatility at a point (actual or estimated)
  const getVol = (strike, expiry) => {
    const key = `${strike}_${expiry}`;
    if (pointMap[key] !== undefined) {
      return pointMap[key];
    }
    
    // Need to estimate this point
    const nearest = getNearestPoints(strike, expiry);
    
    // Get the four corner points
    const points = [
      { strike: nearest.lowerStrike, expiry: nearest.lowerExpiry },
      { strike: nearest.lowerStrike, expiry: nearest.higherExpiry },
      { strike: nearest.higherStrike, expiry: nearest.lowerExpiry },
      { strike: nearest.higherStrike, expiry: nearest.higherExpiry }
    ];
    
    // Get volatilities for corner points (if they exist, otherwise estimate)
    const vols = points.map(p => {
      const key = `${p.strike}_${p.expiry}`;
      if (pointMap[key] !== undefined) {
        return pointMap[key];
      }
      
      // If this corner is also missing, use a simple model
      // Calculate log-moneyness
      const moneyness = Math.log(p.strike / spot);
      // Start with a base volatility (median of known vols)
      const knownVols = Object.values(pointMap);
      const baseVol = knownVols.length > 0 
        ? knownVols.sort((a, b) => a - b)[Math.floor(knownVols.length / 2)]
        : 0.2;
      
      // Apply a simple smile/skew
      return baseVol * (1 + 0.2 * moneyness * moneyness - 0.1 * moneyness);
    });
    
    // Bilinear interpolation
    // First interpolate in strike direction
    const strikeDiff = nearest.higherStrike - nearest.lowerStrike;
    const strikeRatio = strikeDiff === 0 ? 0.5 : (strike - nearest.lowerStrike) / strikeDiff;
    
    const lowerExpiryVol = vols[0] + strikeRatio * (vols[2] - vols[0]);
    const higherExpiryVol = vols[1] + strikeRatio * (vols[3] - vols[1]);
    
    // Then interpolate in expiry direction
    const expiryDiff = nearest.higherExpiry - nearest.lowerExpiry;
    const expiryRatio = expiryDiff === 0 ? 0.5 : (expiry - nearest.lowerExpiry) / expiryDiff;
    
    return lowerExpiryVol + expiryRatio * (higherExpiryVol - lowerExpiryVol);
  };
  
  // Generate full surface grid
  const fullSurface = [];
  
  strikes.forEach(strike => {
    expiries.forEach(expiry => {
      fullSurface.push({
        strike,
        expiry,
        moneyness: strike / spot,
        logMoneyness: Math.log(strike / spot),
        volatility: getVol(strike, expiry)
      });
    });
  });
  
  return fullSurface;
};

/**
 * Convert volatility surface to 3D plot data format
 * @param {Array} surface - Array of surface points
 * @returns {Array} Data for 3D plotting
 */
export const prepareSurfaceData = (surface) => {
  if (!surface || surface.length === 0) {
    return [];
  }
  
  // Format for 3D plotting libraries
  return surface.map(point => ({
    x: point.strike,
    y: point.expiry,
    z: point.volatility * 100, // Convert to percentage
    moneyness: point.moneyness
  }));
};

/**
 * Calculate key volatility surface metrics
 * @param {Array} surface - Array of surface points
 * @returns {Object} Metrics for the surface
 */
export const calculateSurfaceMetrics = (surface) => {
  if (!surface || surface.length === 0) {
    return {
      atmVol: 0,
      skew: 0,
      term: 0,
      volRange: [0, 0]
    };
  }
  
  // Find at-the-money options (moneyness close to 1)
  const atmOptions = surface.filter(p => Math.abs(p.moneyness - 1) < 0.05);
  
  // Calculate ATM volatility
  let atmVol = 0;
  if (atmOptions.length > 0) {
    atmVol = atmOptions.reduce((sum, p) => sum + p.volatility, 0) / atmOptions.length;
  } else {
    // If no ATM options, use options closest to the money
    surface.sort((a, b) => Math.abs(a.moneyness - 1) - Math.abs(b.moneyness - 1));
    atmVol = surface[0].volatility;
  }
  
  // Calculate skew (25-delta risk reversal)
  // As an approximation, using options with moneyness of 0.95 and 1.05
  const otmPutOptions = surface.filter(p => Math.abs(p.moneyness - 0.95) < 0.02);
  const otmCallOptions = surface.filter(p => Math.abs(p.moneyness - 1.05) < 0.02);
  
  let skew = 0;
  if (otmPutOptions.length > 0 && otmCallOptions.length > 0) {
    const putVol = otmPutOptions.reduce((sum, p) => sum + p.volatility, 0) / otmPutOptions.length;
    const callVol = otmCallOptions.reduce((sum, p) => sum + p.volatility, 0) / otmCallOptions.length;
    skew = putVol - callVol;
  }
  
  // Calculate term structure (30-day vs 90-day ATM vol ratio)
  const shortTermOptions = atmOptions.filter(p => Math.abs(p.expiry - 30) < 15);
  const longTermOptions = atmOptions.filter(p => Math.abs(p.expiry - 90) < 20);
  
  let term = 0;
  if (shortTermOptions.length > 0 && longTermOptions.length > 0) {
    const shortVol = shortTermOptions.reduce((sum, p) => sum + p.volatility, 0) / shortTermOptions.length;
    const longVol = longTermOptions.reduce((sum, p) => sum + p.volatility, 0) / longTermOptions.length;
    term = longVol / shortVol - 1; // Positive = upward sloping, Negative = downward sloping
  }
  
  // Calculate volatility range
  const allVols = surface.map(p => p.volatility);
  const minVol = Math.min(...allVols);
  const maxVol = Math.max(...allVols);
  
  return {
    atmVol,
    skew,
    term,
    volRange: [minVol, maxVol],
    minStrike: Math.min(...surface.map(p => p.strike)),
    maxStrike: Math.max(...surface.map(p => p.strike)),
    minExpiry: Math.min(...surface.map(p => p.expiry)),
    maxExpiry: Math.max(...surface.map(p => p.expiry))
  };
};