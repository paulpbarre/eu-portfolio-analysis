/**
 * Black-76 option pricing model for futures options
 * Used for commodity futures options instead of Black-Scholes
 */

// Cumulative standard normal distribution
const normCDF = (x) => {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989423 * Math.exp(-x * x / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return x > 0 ? 1 - p : p;
};

// Standard normal probability density
const normPDF = (x) => {
  return Math.exp(-x * x / 2) / Math.sqrt(2 * Math.PI);
};

/**
 * Calculate Black-76 option price and Greeks for futures options
 * @param {Object} params - Option parameters
 * @param {number} params.futuresPrice - Current futures price (F)
 * @param {number} params.strike - Strike price (K)
 * @param {number} params.timeToExpiry - Time to expiry in years (T)
 * @param {number} params.volatility - Implied volatility (as decimal, e.g. 0.20 for 20%)
 * @param {number} params.riskFreeRate - Risk-free rate (as decimal, e.g. 0.04 for 4%)
 * @param {boolean} params.isCall - True for call, false for put
 * @param {number} params.lots - Number of lots (for position-adjusted Greeks)
 * @returns {Object} Price and Greeks
 */
export const calculateBlack76 = ({
  futuresPrice: F,
  strike: K,
  timeToExpiry: T,
  volatility: sigma,
  riskFreeRate: r = 0.04,
  isCall = true,
  lots = 1
}) => {
  // Handle edge cases
  if (T <= 0) {
    const intrinsicValue = isCall ? Math.max(0, F - K) : Math.max(0, K - F);
    return {
      price: intrinsicValue,
      delta: (intrinsicValue > 0 ? (isCall ? 1 : -1) : 0) * lots,
      gamma: 0,
      vega: 0,
      theta: 0
    };
  }

  if (sigma <= 0 || F <= 0 || K <= 0) {
    return {
      price: 0,
      delta: 0,
      gamma: 0,
      vega: 0,
      theta: 0
    };
  }

  // Black-76 d1 and d2 calculations
  const sqrtT = Math.sqrt(T);
  const d1 = (Math.log(F / K) + (sigma * sigma / 2) * T) / (sigma * sqrtT);
  const d2 = d1 - sigma * sqrtT;

  // Discount factor
  const discountFactor = Math.exp(-r * T);

  // Calculate option price using Black-76
  let price;
  if (isCall) {
    price = discountFactor * (F * normCDF(d1) - K * normCDF(d2));
  } else {
    price = discountFactor * (K * normCDF(-d2) - F * normCDF(-d1));
  }

  // Calculate Greeks for futures options (Black-76)
  
  // Delta: Rate of change of option price with respect to futures price
  let delta;
  if (isCall) {
    delta = discountFactor * normCDF(d1);
  } else {
    delta = discountFactor * (normCDF(d1) - 1);
  }

  // Gamma: Rate of change of delta with respect to futures price  
  const gamma = discountFactor * normPDF(d1) / (F * sigma * sqrtT);

  // Vega: Rate of change of option price with respect to volatility
  // Vega is per 1% change in volatility (divided by 100)
  const vega = discountFactor * F * normPDF(d1) * sqrtT / 100;

  // Theta: Rate of change of option price with respect to time
  // For Black-76, theta is different from Black-Scholes
  let theta;
  if (isCall) {
    theta = -discountFactor * (
      F * normPDF(d1) * sigma / (2 * sqrtT) +
      r * (F * normCDF(d1) - K * normCDF(d2))
    ) / 365; // Convert to daily
  } else {
    theta = -discountFactor * (
      F * normPDF(d1) * sigma / (2 * sqrtT) -
      r * (K * normCDF(-d2) - F * normCDF(-d1))
    ) / 365; // Convert to daily
  }

  // Return position-adjusted Greeks
  return {
    price: price,
    delta: delta * lots,
    gamma: gamma * lots,
    vega: vega * lots,
    theta: theta * lots
  };
};

/**
 * Calculate days to expiry from maturity date string
 * @param {string} maturityDate - Date string in DD/MM/YYYY format
 * @returns {number} Days to expiry
 */
export const calculateDaysToExpiry = (maturityDate) => {
  if (!maturityDate) return 0;
  
  const [day, month, year] = maturityDate.split('/');
  const expiry = new Date(year, month - 1, day);
  const today = new Date();
  
  return Math.max(0, Math.ceil((expiry - today) / (1000 * 60 * 60 * 24)));
};

/**
 * Get contract multiplier for a product
 * @param {string} productName - Product name
 * @returns {number} Contract multiplier
 */
export const getContractMultiplier = (productName) => {
  switch(productName) {
    case 'EU-SMP-MA':
    case 'EU-BUTTER-MA':
      return 5; // 5 metric tons per contract
    default:
      return 1;
  }
};