/**
 * Hedging optimization utilities
 * Provides recommendations for optimal portfolio hedging strategies
 */

import { blackScholes, calculateOptionGreeks, daysToYears } from './optionModels';

/**
 * Calculate the cost of a hedging strategy
 * @param {Array} hedges - Array of hedging instruments
 * @returns {Object} Cost and metrics for the hedging strategy
 */
const calculateHedgingCost = (hedges) => {
  let totalCost = 0;
  let totalDelta = 0;
  let totalGamma = 0;
  let totalVega = 0;
  let totalTheta = 0;
  
  hedges.forEach(hedge => {
    // Premium cost (adjusted for position size)
    totalCost += hedge.premium * Math.abs(hedge.lots);
    
    // Sum up greeks
    totalDelta += hedge.delta;
    totalGamma += hedge.gamma;
    totalVega += hedge.vega;
    totalTheta += hedge.theta;
  });
  
  return {
    cost: totalCost,
    delta: totalDelta,
    gamma: totalGamma,
    vega: totalVega,
    theta: totalTheta,
  };
};

/**
 * Generate list of potential hedging instruments
 * @param {Object} baseStats - Current portfolio Greeks
 * @param {number} spotPrice - Current spot price of the underlying
 * @returns {Array} List of potential hedging instruments
 */
const generatePotentialHedges = (baseStats, spotPrice) => {
  const hedges = [];
  
  // Define different expiries to consider (in days)
  const expiries = [7, 14, 30, 60, 90];
  
  // Define different strikes to consider (as percentage of spot)
  const strikeMultipliers = [0.9, 0.95, 0.975, 1.0, 1.025, 1.05, 1.1];
  
  // Generate options at each expiry and strike
  expiries.forEach(daysToExpiry => {
    const timeToExpiry = daysToYears(daysToExpiry);
    const formattedExpiry = formatExpiryDate(daysToExpiry);
    
    strikeMultipliers.forEach(mult => {
      const strike = spotPrice * mult;
      
      // Add call option
      const call = {
        type: 'call',
        strike,
        expiry: formattedExpiry,
        daysToExpiry,
        premium: blackScholes.price(spotPrice, strike, timeToExpiry, 0.25, 0.05, 'call'),
        delta: blackScholes.delta(spotPrice, strike, timeToExpiry, 0.25, 0.05, 'call'),
        gamma: blackScholes.gamma(spotPrice, strike, timeToExpiry, 0.25, 0.05),
        vega: blackScholes.vega(spotPrice, strike, timeToExpiry, 0.25, 0.05),
        theta: blackScholes.theta(spotPrice, strike, timeToExpiry, 0.25, 0.05, 'call'),
      };
      
      // Add put option
      const put = {
        type: 'put',
        strike,
        expiry: formattedExpiry,
        daysToExpiry,
        premium: blackScholes.price(spotPrice, strike, timeToExpiry, 0.25, 0.05, 'put'),
        delta: blackScholes.delta(spotPrice, strike, timeToExpiry, 0.25, 0.05, 'put'),
        gamma: blackScholes.gamma(spotPrice, strike, timeToExpiry, 0.25, 0.05),
        vega: blackScholes.vega(spotPrice, strike, timeToExpiry, 0.25, 0.05),
        theta: blackScholes.theta(spotPrice, strike, timeToExpiry, 0.25, 0.05, 'put'),
      };
      
      hedges.push(call, put);
    });
    
    // Add future/forward (delta = 1)
    hedges.push({
      type: 'future',
      strike: spotPrice,
      expiry: formattedExpiry,
      daysToExpiry,
      premium: 0,  // Ignoring financing costs for simplicity
      delta: 1,
      gamma: 0,
      vega: 0,
      theta: 0,
    });
  });
  
  return hedges;
};

/**
 * Format expiry date as DD/MM/YYYY
 * @param {number} daysFromNow - Days from current date
 * @returns {string} Formatted date
 */
const formatExpiryDate = (daysFromNow) => {
  const date = new Date();
  date.setDate(date.getDate() + daysFromNow);
  
  const day = date.getDate().toString().padStart(2, '0');
  const month = (date.getMonth() + 1).toString().padStart(2, '0');
  const year = date.getFullYear();
  
  return `${day}/${month}/${year}`;
};

/**
 * Calculate the objective function score for a hedge
 * @param {Object} baseStats - Current portfolio Greeks
 * @param {Object} hedge - Hedging instrument with position size
 * @param {Object} weights - Importance weights for each Greek
 * @returns {number} Score (lower is better)
 */
const calculateHedgeScore = (baseStats, hedge, weights) => {
  // Remaining exposure after applying the hedge
  const remainingDelta = baseStats.delta + hedge.delta;
  const remainingGamma = baseStats.gamma + hedge.gamma;
  const remainingVega = baseStats.vega + hedge.vega;
  const remainingTheta = baseStats.theta + hedge.theta;
  
  // Normalize remaining exposure by the original exposure (to avoid division by zero)
  const normDelta = Math.abs(remainingDelta) / (Math.abs(baseStats.delta) + 0.0001);
  const normGamma = Math.abs(remainingGamma) / (Math.abs(baseStats.gamma) + 0.0001);
  const normVega = Math.abs(remainingVega) / (Math.abs(baseStats.vega) + 0.0001);
  const normTheta = Math.abs(remainingTheta) / (Math.abs(baseStats.theta) + 0.0001);
  
  // Cost factor
  const costFactor = Math.abs(hedge.premium * hedge.lots) / 1000;  // Normalize cost
  
  // Calculate score (weighted sum of remaining exposures and cost)
  const score = 
    weights.delta * normDelta +
    weights.gamma * normGamma +
    weights.vega * normVega +
    weights.theta * normTheta +
    weights.cost * costFactor;
  
  return score;
};

/**
 * Find the optimal hedge for specific greek targets
 * @param {Object} baseStats - Current portfolio Greeks
 * @param {Object} targetStats - Target portfolio Greeks
 * @param {Array} potentialHedges - List of potential hedging instruments
 * @param {Object} weights - Importance weights for each Greek
 * @returns {Array} Optimal hedging strategy
 */
const findOptimalHedge = (baseStats, potentialHedges, targets, weights = { delta: 1, gamma: 0.5, vega: 0.7, theta: 0.3, cost: 0.2 }) => {
  const singleLegHedges = [];
  const twoLegHedges = [];
  
  // For each potential hedge, try different position sizes
  potentialHedges.forEach(hedge => {
    // Calculate size needed to offset delta
    let targetDeltaSize = 0;
    if (Math.abs(hedge.delta) > 0.01) {  // Avoid division by very small numbers
      targetDeltaSize = -baseStats.delta / hedge.delta;
    }
    
    // Try different sizes around the delta-neutral size
    const sizesToTry = [
      targetDeltaSize,
      targetDeltaSize * 0.5,
      targetDeltaSize * 1.5,
      targetDeltaSize * 0.25,
      targetDeltaSize * 1.75,
      -10, 
      -5,
      -2,
      -1,
      1,
      2, 
      5, 
      10
    ];
    
    sizesToTry.forEach(lots => {
      // Round to nearest integer for lots
      const roundedLots = Math.round(lots);
      if (roundedLots === 0) return;
      
      // Create a hedge with the specific position size
      const sizedHedge = {
        ...hedge,
        lots: roundedLots,
        delta: hedge.delta * roundedLots,
        gamma: hedge.gamma * roundedLots,
        vega: hedge.vega * roundedLots,
        theta: hedge.theta * roundedLots
      };
      
      // Calculate score
      const score = calculateHedgeScore(baseStats, sizedHedge, weights);
      
      singleLegHedges.push({
        hedge: sizedHedge,
        score,
        remaining: {
          delta: baseStats.delta + sizedHedge.delta,
          gamma: baseStats.gamma + sizedHedge.gamma,
          vega: baseStats.vega + sizedHedge.vega,
          theta: baseStats.theta + sizedHedge.theta
        }
      });
    });
  });
  
  // Sort single-leg hedges by score (lower is better)
  singleLegHedges.sort((a, b) => a.score - b.score);
  
  // Generate two-leg hedges by combining top single-leg hedges
  for (let i = 0; i < Math.min(10, singleLegHedges.length); i++) {
    for (let j = i + 1; j < Math.min(20, singleLegHedges.length); j++) {
      const hedge1 = singleLegHedges[i].hedge;
      const hedge2 = singleLegHedges[j].hedge;
      
      // Calculate combined effect
      const combinedHedge = {
        legs: [hedge1, hedge2],
        delta: hedge1.delta + hedge2.delta,
        gamma: hedge1.gamma + hedge2.gamma,
        vega: hedge1.vega + hedge2.vega,
        theta: hedge1.theta + hedge2.theta,
        premium: hedge1.premium * Math.abs(hedge1.lots) + hedge2.premium * Math.abs(hedge2.lots)
      };
      
      // Calculate score
      const score = calculateHedgeScore(baseStats, combinedHedge, weights);
      
      twoLegHedges.push({
        hedge: combinedHedge,
        score,
        remaining: {
          delta: baseStats.delta + combinedHedge.delta,
          gamma: baseStats.gamma + combinedHedge.gamma,
          vega: baseStats.vega + combinedHedge.vega,
          theta: baseStats.theta + combinedHedge.theta
        }
      });
    }
  }
  
  // Sort two-leg hedges by score
  twoLegHedges.sort((a, b) => a.score - b.score);
  
  // Return top hedges from both categories
  return {
    singleLeg: singleLegHedges.slice(0, 5),
    twoLeg: twoLegHedges.slice(0, 5)
  };
};

/**
 * Generate hedging strategies focused on specific Greeks
 * @param {Object} baseStats - Current portfolio Greeks
 * @param {number} spotPrice - Current spot price
 * @returns {Object} Different hedging strategies
 */
export const generateHedgingStrategies = (baseStats, spotPrice) => {
  // Generate potential hedging instruments
  const potentialHedges = generatePotentialHedges(baseStats, spotPrice);
  
  // Define different hedging objectives
  const strategies = {
    deltaNeutral: findOptimalHedge(baseStats, potentialHedges, {}, { delta: 1, gamma: 0.1, vega: 0.1, theta: 0.1, cost: 0.2 }),
    deltaGammaNeutral: findOptimalHedge(baseStats, potentialHedges, {}, { delta: 1, gamma: 1, vega: 0.1, theta: 0.1, cost: 0.2 }),
    vegaNeutral: findOptimalHedge(baseStats, potentialHedges, {}, { delta: 0.3, gamma: 0.1, vega: 1, theta: 0.1, cost: 0.2 }),
    lowCost: findOptimalHedge(baseStats, potentialHedges, {}, { delta: 0.5, gamma: 0.3, vega: 0.3, theta: 0.1, cost: 1 }),
    balanced: findOptimalHedge(baseStats, potentialHedges, {}, { delta: 0.7, gamma: 0.5, vega: 0.5, theta: 0.3, cost: 0.5 })
  };
  
  return strategies;
};

/**
 * Analyze the portfolio to identify hedging needs
 * @param {Object} greekProfile - Portfolio Greek profile
 * @returns {Object} Hedging recommendations
 */
export const analyzeHedgingNeeds = (greekProfile) => {
  if (!greekProfile) {
    return { needsHedging: false, message: "Insufficient data for analysis" };
  }
  
  const { delta, gamma, vega, theta } = greekProfile;
  
  // Determine hedging needs based on Greek exposures
  const deltaNeedsHedging = Math.abs(delta) > 10;
  const gammaNeedsHedging = Math.abs(gamma) > 5;
  const vegaNeedsHedging = Math.abs(vega) > 50;
  const thetaNeedsHedging = theta < -100;
  
  // Overall hedging need
  const needsHedging = deltaNeedsHedging || gammaNeedsHedging || vegaNeedsHedging || thetaNeedsHedging;
  
  // Generate prioritized hedging needs
  const hedgingPriorities = [];
  
  if (deltaNeedsHedging) {
    hedgingPriorities.push({
      greek: 'delta',
      priority: Math.abs(delta) > 30 ? 'high' : 'medium',
      message: delta > 0 
        ? `Long delta position (${delta.toFixed(1)}) exposes portfolio to downside price risk.` 
        : `Short delta position (${delta.toFixed(1)}) exposes portfolio to upside price risk.`
    });
  }
  
  if (gammaNeedsHedging) {
    hedgingPriorities.push({
      greek: 'gamma',
      priority: Math.abs(gamma) > 15 ? 'high' : 'medium',
      message: gamma > 0 
        ? `Long gamma position (${gamma.toFixed(1)}) could benefit from large price moves but incurs theta decay.` 
        : `Short gamma position (${gamma.toFixed(1)}) is vulnerable to large price moves in either direction.`
    });
  }
  
  if (vegaNeedsHedging) {
    hedgingPriorities.push({
      greek: 'vega',
      priority: Math.abs(vega) > 150 ? 'high' : 'medium',
      message: vega > 0 
        ? `Long vega position (${vega.toFixed(1)}) exposes portfolio to volatility decreases.` 
        : `Short vega position (${vega.toFixed(1)}) exposes portfolio to volatility increases.`
    });
  }
  
  if (thetaNeedsHedging) {
    hedgingPriorities.push({
      greek: 'theta',
      priority: theta < -200 ? 'high' : 'medium',
      message: `Negative theta (${theta.toFixed(1)}) results in daily time decay losses.`
    });
  }
  
  // Sort by priority
  hedgingPriorities.sort((a, b) => {
    if (a.priority === 'high' && b.priority !== 'high') return -1;
    if (a.priority !== 'high' && b.priority === 'high') return 1;
    return 0;
  });
  
  // Generate summary message
  let message = "No hedging action needed at this time.";
  if (needsHedging) {
    const greeksToHedge = hedgingPriorities.map(p => p.greek).join(', ');
    message = `Portfolio has significant exposure to ${greeksToHedge}. Consider hedging strategies to reduce risk.`;
  }
  
  return {
    needsHedging,
    message,
    priorities: hedgingPriorities
  };
};