/**
 * ML-powered volatility forecasting utilities
 * Simulates ML capabilities with statistical models for forecasting
 */

// GARCH model parameter estimation (simplified)
function estimateGarchParameters(volHistory, p = 1, q = 1) {
  if (!volHistory || volHistory.length < 20) {
    return { alpha: 0.1, beta: 0.85, omega: 0.05 };  // Default parameters
  }
  
  // Calculate returns
  const returns = [];
  for (let i = 1; i < volHistory.length; i++) {
    returns.push(volHistory[i] / volHistory[i-1] - 1);
  }
  
  // Calculate squared returns
  const squaredReturns = returns.map(r => r * r);
  
  // Simplistic parameter estimation based on autocorrelation
  const mean = squaredReturns.reduce((a, b) => a + b, 0) / squaredReturns.length;
  
  let autocorr = 0;
  for (let i = 1; i < squaredReturns.length; i++) {
    autocorr += (squaredReturns[i] - mean) * (squaredReturns[i-1] - mean);
  }
  autocorr /= squaredReturns.reduce((a, b) => a + (b - mean) * (b - mean), 0);
  
  // Convert autocorrelation to GARCH parameters
  let beta = Math.min(Math.max(autocorr, 0.5), 0.95); // Constrain beta
  let alpha = Math.min(Math.max(0.1, 1 - beta - 0.01), 0.4); // Alpha + beta < 1 for stationarity
  let omega = mean * (1 - alpha - beta);
  
  return { alpha, beta, omega };
}

/**
 * Forecast volatility using GARCH model
 * @param {Array} volHistory - Historical volatility time series
 * @param {number} days - Number of days to forecast
 * @returns {Array} Forecasted volatility
 */
export function forecastVolatility(volHistory, days = 30) {
  if (!volHistory || volHistory.length < 2) {
    return Array(days).fill(volHistory?.[0] || 0.2); // Default 20% vol
  }
  
  // Estimate GARCH parameters
  const { alpha, beta, omega } = estimateGarchParameters(volHistory);
  
  // Initialize variance with last observed value
  let lastVol = volHistory[volHistory.length - 1];
  let lastVariance = lastVol * lastVol;
  
  // Forecast future variance
  const forecast = [];
  for (let i = 0; i < days; i++) {
    // GARCH(1,1) formula: σ²(t) = ω + α·ε²(t-1) + β·σ²(t-1)
    // For forecasting, we set ε²(t) = σ²(t) as its expected value
    lastVariance = omega + alpha * lastVariance + beta * lastVariance;
    forecast.push(Math.sqrt(lastVariance));
  }
  
  return forecast;
}

/**
 * Detect volatility regime (low, medium, high) based on historical data
 * @param {Array} volHistory - Historical volatility time series
 * @returns {Object} Volatility regime information
 */
export function detectVolatilityRegime(volHistory) {
  if (!volHistory || volHistory.length < 10) {
    return { regime: 'unknown', percentile: 50, value: 0 };
  }
  
  // Calculate percentiles
  const sorted = [...volHistory].sort((a, b) => a - b);
  const lowThreshold = sorted[Math.floor(sorted.length * 0.33)];
  const highThreshold = sorted[Math.floor(sorted.length * 0.67)];
  
  // Current volatility (most recent)
  const currentVol = volHistory[volHistory.length - 1];
  
  // Determine regime
  let regime = 'medium';
  if (currentVol <= lowThreshold) {
    regime = 'low';
  } else if (currentVol >= highThreshold) {
    regime = 'high';
  }
  
  // Calculate percentile of current volatility
  const percentile = sorted.findIndex(v => v >= currentVol) / sorted.length * 100;
  
  return {
    regime,
    percentile,
    value: currentVol,
    lowThreshold,
    highThreshold,
    historicalMean: sorted.reduce((a, b) => a + b, 0) / sorted.length,
    historicalMin: sorted[0],
    historicalMax: sorted[sorted.length - 1]
  };
}

/**
 * Generate synthetic historical volatility data
 * This function is used for demonstration purposes
 * @param {number} days - Number of days of history to generate
 * @param {number} volatilityMean - Mean volatility level
 * @returns {Array} Synthetic historical volatility data
 */
export function generateSyntheticVolHistory(days = 252, volatilityMean = 0.2) {
  const history = [];
  let currentVol = volatilityMean;
  
  // Parameters for volatility process
  const meanReversion = 0.01; // Speed of mean reversion
  const volOfVol = 0.05; // Volatility of volatility
  
  for (let i = 0; i < days; i++) {
    // Add random noise with mean reversion
    const shock = (Math.random() * 2 - 1) * volOfVol;
    currentVol = currentVol + meanReversion * (volatilityMean - currentVol) + shock * currentVol;
    
    // Ensure volatility stays positive
    currentVol = Math.max(currentVol, 0.05);
    
    history.push(currentVol);
  }
  
  return history;
}

/**
 * Find similar historical volatility patterns and predict future movements
 * @param {Array} volHistory - Historical volatility time series
 * @param {number} lookbackDays - Number of days to look back for pattern matching
 * @param {number} forecastDays - Number of days to forecast
 * @returns {Object} Forecast results including similar patterns
 */
export function patternBasedVolatilityForecast(volHistory, lookbackDays = 20, forecastDays = 30) {
  if (!volHistory || volHistory.length < lookbackDays + forecastDays) {
    // Generate synthetic data if history is insufficient
    volHistory = generateSyntheticVolHistory(252);
  }
  
  // Extract the recent pattern we want to match
  const recentPattern = volHistory.slice(-lookbackDays);
  
  // Normalize recent pattern
  const recentMean = recentPattern.reduce((a, b) => a + b, 0) / recentPattern.length;
  const normalizedRecent = recentPattern.map(v => v / recentMean);
  
  // Find similar patterns in history
  const similarPatterns = [];
  
  for (let i = 0; i < volHistory.length - lookbackDays - forecastDays; i++) {
    const pattern = volHistory.slice(i, i + lookbackDays);
    const patternMean = pattern.reduce((a, b) => a + b, 0) / pattern.length;
    const normalizedPattern = pattern.map(v => v / patternMean);
    
    // Calculate similarity (Euclidean distance)
    let distance = 0;
    for (let j = 0; j < lookbackDays; j++) {
      const diff = normalizedPattern[j] - normalizedRecent[j];
      distance += diff * diff;
    }
    distance = Math.sqrt(distance);
    
    // If similar enough, add to our collection
    if (distance < 0.5) {  // Similarity threshold
      const subsequentPattern = volHistory.slice(i + lookbackDays, i + lookbackDays + forecastDays);
      similarPatterns.push({
        distance,
        pattern,
        subsequentPattern,
        startIndex: i,
        endIndex: i + lookbackDays - 1,
        forecastStartIndex: i + lookbackDays,
        forecastEndIndex: i + lookbackDays + forecastDays - 1
      });
    }
  }
  
  // Sort by similarity (lowest distance first)
  similarPatterns.sort((a, b) => a.distance - b.distance);
  
  // Take top most similar patterns
  const topPatterns = similarPatterns.slice(0, 3);
  
  // Weight forecasts by similarity
  const forecast = new Array(forecastDays).fill(0);
  let totalWeight = 0;
  
  topPatterns.forEach(pattern => {
    const weight = 1 / (pattern.distance + 0.01);  // Inverse distance weighting
    for (let i = 0; i < forecastDays; i++) {
      forecast[i] += pattern.subsequentPattern[i] * weight;
    }
    totalWeight += weight;
  });
  
  // Normalize by weights
  if (totalWeight > 0) {
    for (let i = 0; i < forecastDays; i++) {
      forecast[i] /= totalWeight;
    }
  } else {
    // Fallback to GARCH forecast if no similar patterns found
    forecast.splice(0, forecast.length, ...forecastVolatility(volHistory, forecastDays));
  }
  
  return {
    forecast,
    similarPatterns: topPatterns,
    confidence: Math.min(1, topPatterns.length / 3) * 100
  };
}

/**
 * Generate recommendations based on volatility forecast
 * @param {Array} volForecast - Forecasted volatility series
 * @param {Object} currentGreeks - Current portfolio greek exposures
 * @returns {Array} List of trading recommendations
 */
export function generateVolatilityRecommendations(volForecast, currentGreeks) {
  if (!volForecast || volForecast.length === 0) {
    return [];
  }
  
  // Current and forecasted volatility
  const currentVol = volForecast[0];
  const forecastedVol = volForecast[volForecast.length - 1];
  const shortTermVol = volForecast[Math.min(7, volForecast.length - 1)];
  
  // Calculate expected change
  const volChange = (forecastedVol - currentVol) / currentVol;
  const shortTermVolChange = (shortTermVol - currentVol) / currentVol;
  
  // Create recommendation object
  const recommendations = [];
  
  // Check current vega exposure
  if (currentGreeks && 'vega' in currentGreeks) {
    const vegaExposure = currentGreeks.vega;
    
    // Base recommendations on vega exposure and vol forecast
    if (volChange > 0.1) {  // Vol expected to rise by more than 10%
      if (vegaExposure < 0) {
        recommendations.push({
          type: 'warning',
          message: 'Negative vega exposure with forecasted volatility increase. Consider reducing short vega positions.',
          severity: 'high',
          reason: `Forecasted ${(volChange * 100).toFixed(1)}% volatility increase in 30 days, ${(shortTermVolChange * 100).toFixed(1)}% in 7 days.`
        });
      } else {
        recommendations.push({
          type: 'positive',
          message: 'Positive vega exposure matches forecasted volatility increase.',
          severity: 'medium',
          reason: `Forecasted ${(volChange * 100).toFixed(1)}% volatility increase in 30 days.`
        });
      }
    } else if (volChange < -0.1) {  // Vol expected to fall by more than 10%
      if (vegaExposure > 0) {
        recommendations.push({
          type: 'warning',
          message: 'Positive vega exposure with forecasted volatility decrease. Consider reducing long vega positions.',
          severity: 'high',
          reason: `Forecasted ${(-volChange * 100).toFixed(1)}% volatility decrease in 30 days, ${(-shortTermVolChange * 100).toFixed(1)}% in 7 days.`
        });
      } else {
        recommendations.push({
          type: 'positive',
          message: 'Negative vega exposure matches forecasted volatility decrease.',
          severity: 'medium',
          reason: `Forecasted ${(-volChange * 100).toFixed(1)}% volatility decrease in 30 days.`
        });
      }
    } else {
      recommendations.push({
        type: 'neutral',
        message: 'Volatility forecast suggests stable conditions.',
        severity: 'low',
        reason: `Forecasted ${Math.abs(volChange * 100).toFixed(1)}% volatility change in 30 days.`
      });
    }
    
    // Check for high theta/vega ratio
    if (currentGreeks.theta && Math.abs(currentGreeks.theta / (currentGreeks.vega || 1)) > 0.1) {
      recommendations.push({
        type: 'warning',
        message: 'High theta/vega ratio. Time decay is significant relative to volatility exposure.',
        severity: 'medium',
        reason: `Current theta/vega ratio: ${(currentGreeks.theta / (currentGreeks.vega || 1)).toFixed(3)}.`
      });
    }
  }
  
  // Check volatility trading opportunities
  const volTrend = volForecast.slice(1).map((vol, i) => vol - volForecast[i]);
  const increasingCount = volTrend.filter(change => change > 0).length;
  const decreasingCount = volTrend.filter(change => change < 0).length;
  
  if (increasingCount > 0.7 * volTrend.length) {
    recommendations.push({
      type: 'opportunity',
      message: 'Consistent volatility increase forecasted. Consider long vega strategies.',
      severity: 'medium',
      reason: `${increasingCount} of ${volTrend.length} days show increasing volatility.`
    });
  } else if (decreasingCount > 0.7 * volTrend.length) {
    recommendations.push({
      type: 'opportunity',
      message: 'Consistent volatility decrease forecasted. Consider short vega strategies or selling options.',
      severity: 'medium',
      reason: `${decreasingCount} of ${volTrend.length} days show decreasing volatility.`
    });
  }
  
  return recommendations;
}

/**
 * Volatility seasonality detector
 * Analyzes historical volatility data for seasonal patterns
 * @param {Array} volHistory - Historical daily volatility data spanning multiple years
 * @returns {Object} Seasonality analysis results
 */
export function detectVolatilitySeasonality(volHistory) {
  // If insufficient data, return default values
  if (!volHistory || volHistory.length < 365) {
    return {
      monthlyEffect: {},
      dayOfWeekEffect: {},
      hasSeasonality: false,
      confidence: 0,
      message: "Insufficient data for seasonality analysis"
    };
  }
  
  // Create synthetic dates for the volatility history
  // Assuming volHistory[0] is today and going backward
  const today = new Date();
  const dates = [];
  
  for (let i = 0; i < volHistory.length; i++) {
    const date = new Date(today);
    date.setDate(today.getDate() - (volHistory.length - 1 - i));
    dates.push(date);
  }
  
  // Monthly analysis
  const monthlyData = {};
  for (let month = 0; month < 12; month++) {
    monthlyData[month] = {
      sum: 0,
      count: 0,
      values: []
    };
  }
  
  // Day of week analysis
  const dowData = {};
  for (let day = 0; day < 7; day++) {
    dowData[day] = {
      sum: 0,
      count: 0,
      values: []
    };
  }
  
  // Collect data by month and day of week
  for (let i = 0; i < volHistory.length; i++) {
    const date = dates[i];
    const month = date.getMonth();
    const dayOfWeek = date.getDay();
    const vol = volHistory[i];
    
    monthlyData[month].sum += vol;
    monthlyData[month].count += 1;
    monthlyData[month].values.push(vol);
    
    dowData[dayOfWeek].sum += vol;
    dowData[dayOfWeek].count += 1;
    dowData[dayOfWeek].values.push(vol);
  }
  
  // Calculate averages and deviations
  const overallAvg = volHistory.reduce((a, b) => a + b, 0) / volHistory.length;
  
  const monthlyEffect = {};
  for (let month = 0; month < 12; month++) {
    const data = monthlyData[month];
    if (data.count > 0) {
      const avg = data.sum / data.count;
      const relativeEffect = (avg / overallAvg - 1) * 100; // Percentage difference from overall average
      
      // Calculate statistical significance (t-statistic)
      const variance = data.values.reduce((sum, val) => sum + Math.pow(val - avg, 2), 0) / data.count;
      const stdDev = Math.sqrt(variance);
      const stdError = stdDev / Math.sqrt(data.count);
      const tStat = (avg - overallAvg) / stdError;
      const significant = Math.abs(tStat) > 1.96; // 95% confidence
      
      const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 
                          'July', 'August', 'September', 'October', 'November', 'December'];
      
      monthlyEffect[monthNames[month]] = {
        avg,
        relativeEffect,
        count: data.count,
        significant,
        tStatistic: tStat
      };
    }
  }
  
  const dayOfWeekEffect = {};
  for (let day = 0; day < 7; day++) {
    const data = dowData[day];
    if (data.count > 0) {
      const avg = data.sum / data.count;
      const relativeEffect = (avg / overallAvg - 1) * 100;
      
      // Calculate statistical significance
      const variance = data.values.reduce((sum, val) => sum + Math.pow(val - avg, 2), 0) / data.count;
      const stdDev = Math.sqrt(variance);
      const stdError = stdDev / Math.sqrt(data.count);
      const tStat = (avg - overallAvg) / stdError;
      const significant = Math.abs(tStat) > 1.96;
      
      const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
      
      dayOfWeekEffect[dayNames[day]] = {
        avg,
        relativeEffect,
        count: data.count,
        significant,
        tStatistic: tStat
      };
    }
  }
  
  // Find significant effects
  const significantMonthEffects = Object.values(monthlyEffect).filter(e => e.significant);
  const significantDayEffects = Object.values(dayOfWeekEffect).filter(e => e.significant);
  
  // Determine if there's evidence of seasonality
  const hasSeasonality = significantMonthEffects.length >= 1 || significantDayEffects.length >= 1;
  
  // Calculate confidence level based on strength of evidence
  const confidence = Math.min(100, 
    (significantMonthEffects.length / 12) * 60 + 
    (significantDayEffects.length / 7) * 40
  );
  
  // Generate message
  let message = hasSeasonality ? 
    "Detected seasonality patterns in volatility. " : 
    "No significant seasonality detected in volatility.";
  
  if (significantMonthEffects.length > 0) {
    const highestEffect = [...significantMonthEffects].sort((a, b) => 
      Math.abs(b.relativeEffect) - Math.abs(a.relativeEffect)
    )[0];
    
    const monthName = Object.keys(monthlyEffect).find(
      month => monthlyEffect[month].relativeEffect === highestEffect.relativeEffect
    );
    
    message += ` ${monthName} shows ${highestEffect.relativeEffect > 0 ? 'higher' : 'lower'} volatility (${highestEffect.relativeEffect.toFixed(1)}%).`;
  }
  
  return {
    monthlyEffect,
    dayOfWeekEffect,
    hasSeasonality,
    confidence,
    message
  };
}