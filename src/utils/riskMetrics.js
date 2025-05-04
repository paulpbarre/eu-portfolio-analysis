/**
 * Advanced Risk Metrics for Options Portfolio Analysis
 * Implements VaR (Value at Risk), Expected Shortfall, and other risk measures
 */

/**
 * Calculate Value at Risk (VaR) using historical simulation
 * @param {Array} returns - Historical returns as decimal values (e.g., 0.01 for 1%)
 * @param {number} confidence - Confidence level (e.g., 0.95 for 95%)
 * @param {number} portfolioValue - Current portfolio value
 * @returns {Object} VaR information including absolute and percentage values
 */
export const calculateHistoricalVaR = (returns, confidence = 0.95, portfolioValue = 1) => {
  if (!returns || returns.length === 0) {
    return { value: 0, percent: 0, message: "Insufficient data" };
  }
  
  // Sort returns from worst to best
  const sortedReturns = [...returns].sort((a, b) => a - b);
  
  // Find the index corresponding to the confidence level
  const index = Math.floor(sortedReturns.length * (1 - confidence));
  
  // Get the return at that index (this is the VaR in percentage terms)
  const varPercent = -sortedReturns[index];
  
  // Convert to absolute value
  const varValue = portfolioValue * varPercent;
  
  return {
    value: varValue,
    percent: varPercent * 100, // Convert to percentage
    confidenceLevel: confidence * 100,
    message: `At ${confidence * 100}% confidence, the portfolio could lose up to ${(varPercent * 100).toFixed(2)}% (${varValue.toFixed(2)}) in one day.`
  };
};

/**
 * Calculate Expected Shortfall (Conditional VaR)
 * @param {Array} returns - Historical returns as decimal values
 * @param {number} confidence - Confidence level (e.g., 0.95 for 95%)
 * @param {number} portfolioValue - Current portfolio value
 * @returns {Object} Expected Shortfall information
 */
export const calculateExpectedShortfall = (returns, confidence = 0.95, portfolioValue = 1) => {
  if (!returns || returns.length === 0) {
    return { value: 0, percent: 0, message: "Insufficient data" };
  }
  
  // Sort returns from worst to best
  const sortedReturns = [...returns].sort((a, b) => a - b);
  
  // Find the index corresponding to the confidence level
  const index = Math.floor(sortedReturns.length * (1 - confidence));
  
  // Get all returns worse than VaR
  const tailReturns = sortedReturns.slice(0, index + 1);
  
  // Calculate average of tail returns
  const avgTailReturn = tailReturns.reduce((sum, r) => sum + r, 0) / tailReturns.length;
  
  // Expected shortfall is the negative of this average
  const esPercent = -avgTailReturn;
  const esValue = portfolioValue * esPercent;
  
  return {
    value: esValue,
    percent: esPercent * 100,
    confidenceLevel: confidence * 100,
    message: `The average loss in the ${(1 - confidence) * 100}% worst case scenarios is ${(esPercent * 100).toFixed(2)}% (${esValue.toFixed(2)}).`
  };
};

/**
 * Simulate historical returns based on option greeks
 * @param {Object} greekProfile - Object containing portfolio greek exposures
 * @param {number} days - Number of days to simulate
 * @param {Array} priceVolHistory - Historical price and vol changes
 * @returns {Array} Array of simulated daily returns
 */
export const simulateReturnsFromGreeks = (greekProfile, days = 252, priceVolHistory = null) => {
  // If historical data is provided, use it
  if (priceVolHistory && priceVolHistory.length > 0) {
    return priceVolHistory.map(day => {
      const { priceChange, volChange } = day;
      const pricePct = priceChange / 100;
      const volPct = volChange / 100;
      
      // Calculate return components
      const deltaComponent = greekProfile.delta * pricePct;
      const gammaComponent = 0.5 * greekProfile.gamma * pricePct * pricePct;
      const vegaComponent = greekProfile.vega * volPct;
      const thetaComponent = greekProfile.theta / 365;
      
      return deltaComponent + gammaComponent + vegaComponent + thetaComponent;
    });
  }
  
  // Otherwise, generate simulated returns using Monte Carlo
  const returns = [];
  
  // Parameters for simulation
  const annualVol = 0.20; // 20% annual volatility for price
  const dailyVol = annualVol / Math.sqrt(252);
  
  // Volatility of volatility (vol of vol)
  const volOfVol = 0.08; // 8% daily changes in volatility
  
  for (let i = 0; i < days; i++) {
    // Generate random price and vol changes
    const priceChange = generateRandom(0, dailyVol);
    const volChange = generateRandom(0, volOfVol);
    
    // Calculate return components
    const deltaComponent = greekProfile.delta * priceChange;
    const gammaComponent = 0.5 * greekProfile.gamma * priceChange * priceChange;
    const vegaComponent = greekProfile.vega * volChange;
    const thetaComponent = greekProfile.theta / 365;
    
    returns.push(deltaComponent + gammaComponent + vegaComponent + thetaComponent);
  }
  
  return returns;
};

/**
 * Generate random numbers from a normal distribution
 * @param {number} mean - Mean of the distribution
 * @param {number} stdDev - Standard deviation
 * @returns {number} Random value
 */
const generateRandom = (mean = 0, stdDev = 1) => {
  // Box-Muller transform for normal distribution
  const u1 = 1 - Math.random(); // Convert [0,1) to (0,1]
  const u2 = 1 - Math.random();
  const z0 = Math.sqrt(-2.0 * Math.log(u1)) * Math.cos(2.0 * Math.PI * u2);
  return z0 * stdDev + mean;
};

/**
 * Calculate portfolio metrics for stress testing
 * @param {Object} greekProfile - Greek profile of the portfolio
 * @param {Array} scenarios - Array of stress scenarios
 * @returns {Array} Results for each scenario
 */
export const calculateStressScenarios = (greekProfile, scenarios) => {
  return scenarios.map(scenario => {
    const { name, priceMove, volMove, timeMove = 1 } = scenario;
    
    // Convert from percentages to decimals
    const pricePct = priceMove / 100;
    const volPct = volMove / 100;
    
    // Calculate impacts
    const deltaImpact = greekProfile.delta * pricePct;
    const gammaImpact = 0.5 * greekProfile.gamma * pricePct * pricePct;
    const vegaImpact = greekProfile.vega * volPct;
    const thetaImpact = (greekProfile.theta / 365) * timeMove;
    
    // Total impact
    const totalImpact = deltaImpact + gammaImpact + vegaImpact + thetaImpact;
    
    return {
      name,
      priceMove,
      volMove,
      timeMove,
      deltaImpact,
      gammaImpact,
      vegaImpact,
      thetaImpact,
      totalImpact
    };
  });
};

/**
 * Calculate portfolio risk metrics
 * @param {Object} greekProfile - Portfolio greek profile
 * @param {number} portfolioValue - Current portfolio value
 * @returns {Object} Risk metrics including VAR, leverage, exposure ratios
 */
export const calculatePortfolioRiskMetrics = (greekProfile, positions, portfolioValue) => {
  // If insufficient data
  if (!greekProfile || !positions || positions.length === 0) {
    return {
      message: "Insufficient data for risk calculation"
    };
  }
  
  // Calculate notional exposure (sum of absolute notional values)
  const notionalExposure = positions.reduce((sum, pos) => sum + Math.abs(pos.Notional || 0), 0);
  
  // Calculate leverage
  const leverage = notionalExposure / portfolioValue;
  
  // Calculate concentration (HHI index)
  const productExposures = {};
  positions.forEach(pos => {
    const product = pos.product_name;
    if (!productExposures[product]) {
      productExposures[product] = 0;
    }
    productExposures[product] += Math.abs(pos.Notional || 0);
  });
  
  // Calculate HHI index (Herfindahl-Hirschman Index for concentration)
  let sumSquaredShares = 0;
  Object.values(productExposures).forEach(exposure => {
    const marketShare = exposure / notionalExposure;
    sumSquaredShares += marketShare * marketShare;
  });
  
  // VaR calculation based on greeks
  const simulatedReturns = simulateReturnsFromGreeks(greekProfile, 1000);
  const varMetrics = calculateHistoricalVaR(simulatedReturns, 0.95, portfolioValue);
  const esMetrics = calculateExpectedShortfall(simulatedReturns, 0.95, portfolioValue);
  
  // Other risk ratios
  const vegaTheta = greekProfile.vega / (Math.abs(greekProfile.theta) || 1);
  const absGammaDelta = Math.abs(greekProfile.gamma) / (Math.abs(greekProfile.delta) || 1);
  
  return {
    var: varMetrics,
    expectedShortfall: esMetrics,
    leverage: leverage,
    concentrationHHI: sumSquaredShares,
    concentrationRisk: sumSquaredShares > 0.25 ? "High" : sumSquaredShares > 0.15 ? "Medium" : "Low",
    vegaThetaRatio: vegaTheta,
    gammaByDelta: absGammaDelta,
    notionalExposure
  };
};

// Prepare some predefined stress scenarios for portfolio testing
export const getPredefinedStressScenarios = () => [
  { name: "Market Crash", priceMove: -15, volMove: 100, timeMove: 1 },
  { name: "Flash Crash", priceMove: -7, volMove: 50, timeMove: 1 },
  { name: "Volatility Spike", priceMove: -5, volMove: 80, timeMove: 1 },
  { name: "Volatility Collapse", priceMove: 2, volMove: -30, timeMove: 1 },
  { name: "Strong Bull", priceMove: 10, volMove: -15, timeMove: 1 },
  { name: "Slow Grind Down", priceMove: -8, volMove: 10, timeMove: 5 },
  { name: "Weekend Risk", priceMove: 0, volMove: 0, timeMove: 3 }
];