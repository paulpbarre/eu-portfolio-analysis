/**
 * Option pricing and greeks calculation utilities
 */

/**
 * Black-Scholes option pricing model
 */
export const blackScholes = {
  /**
   * Calculate option price
   * @param {number} spot - Current price of the underlying
   * @param {number} strike - Strike price of the option
   * @param {number} timeToExpiry - Time to expiry in years
   * @param {number} volatility - Implied volatility (e.g., 0.2 for 20%)
   * @param {number} interestRate - Risk-free interest rate (e.g., 0.05 for 5%)
   * @param {string} type - Option type: 'call' or 'put'
   * @returns {number} Option price
   */
  price(spot, strike, timeToExpiry, volatility, interestRate = 0.05, type = 'call') {
    if (timeToExpiry < 0.00001) {
      // For nearly expired options, use intrinsic value
      return type === 'call' 
        ? Math.max(0, spot - strike) 
        : Math.max(0, strike - spot);
    }
    
    const d1 = (Math.log(spot / strike) + (interestRate + 0.5 * volatility * volatility) * timeToExpiry) / 
              (volatility * Math.sqrt(timeToExpiry));
    const d2 = d1 - volatility * Math.sqrt(timeToExpiry);
    
    if (type === 'call') {
      return spot * this.normCDF(d1) - strike * Math.exp(-interestRate * timeToExpiry) * this.normCDF(d2);
    } else {
      return strike * Math.exp(-interestRate * timeToExpiry) * this.normCDF(-d2) - spot * this.normCDF(-d1);
    }
  },
  
  /**
   * Calculate option delta
   * @param {Object} params - Same parameters as price function
   * @returns {number} Option delta
   */
  delta(spot, strike, timeToExpiry, volatility, interestRate = 0.05, type = 'call') {
    if (timeToExpiry < 0.00001) {
      // For nearly expired options
      if (type === 'call') {
        return spot > strike ? 1 : 0;
      } else {
        return spot < strike ? -1 : 0;
      }
    }
    
    const d1 = (Math.log(spot / strike) + (interestRate + 0.5 * volatility * volatility) * timeToExpiry) / 
              (volatility * Math.sqrt(timeToExpiry));
    
    return type === 'call' ? this.normCDF(d1) : this.normCDF(d1) - 1;
  },
  
  /**
   * Calculate option gamma
   * @param {Object} params - Same parameters as price function
   * @returns {number} Option gamma
   */
  gamma(spot, strike, timeToExpiry, volatility, interestRate = 0.05) {
    if (timeToExpiry < 0.00001) return 0;
    
    const d1 = (Math.log(spot / strike) + (interestRate + 0.5 * volatility * volatility) * timeToExpiry) / 
              (volatility * Math.sqrt(timeToExpiry));
    
    return this.normPDF(d1) / (spot * volatility * Math.sqrt(timeToExpiry));
  },
  
  /**
   * Calculate option vega
   * @param {Object} params - Same parameters as price function
   * @returns {number} Option vega (for 1% change in volatility)
   */
  vega(spot, strike, timeToExpiry, volatility, interestRate = 0.05) {
    if (timeToExpiry < 0.00001) return 0;
    
    const d1 = (Math.log(spot / strike) + (interestRate + 0.5 * volatility * volatility) * timeToExpiry) / 
              (volatility * Math.sqrt(timeToExpiry));
    
    // Return vega for a 1% change in volatility
    return spot * Math.sqrt(timeToExpiry) * this.normPDF(d1) * 0.01;
  },
  
  /**
   * Calculate option theta
   * @param {Object} params - Same parameters as price function
   * @returns {number} Option theta (for 1 day change)
   */
  theta(spot, strike, timeToExpiry, volatility, interestRate = 0.05, type = 'call') {
    if (timeToExpiry < 0.00001) return 0;
    
    const d1 = (Math.log(spot / strike) + (interestRate + 0.5 * volatility * volatility) * timeToExpiry) / 
              (volatility * Math.sqrt(timeToExpiry));
    const d2 = d1 - volatility * Math.sqrt(timeToExpiry);
    
    // Base theta calculation (for 1 year)
    let theta;
    if (type === 'call') {
      theta = -spot * this.normPDF(d1) * volatility / (2 * Math.sqrt(timeToExpiry)) - 
              interestRate * strike * Math.exp(-interestRate * timeToExpiry) * this.normCDF(d2);
    } else {
      theta = -spot * this.normPDF(d1) * volatility / (2 * Math.sqrt(timeToExpiry)) + 
              interestRate * strike * Math.exp(-interestRate * timeToExpiry) * this.normCDF(-d2);
    }
    
    // Convert to daily theta
    return theta / 365;
  },
  
  /**
   * Calculate cumulative normal distribution function
   * @param {number} x - Input value
   * @returns {number} Cumulative probability
   */
  normCDF(x) {
    const a1 = 0.254829592;
    const a2 = -0.284496736;
    const a3 = 1.421413741;
    const a4 = -1.453152027;
    const a5 = 1.061405429;
    const p = 0.3275911;
    
    const sign = x < 0 ? -1 : 1;
    const absX = Math.abs(x);
    
    const t = 1.0 / (1.0 + p * absX);
    const erf = 1.0 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-absX * absX);
    
    return 0.5 * (1.0 + sign * erf);
  },
  
  /**
   * Calculate normal probability density function
   * @param {number} x - Input value
   * @returns {number} Probability density
   */
  normPDF(x) {
    return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
  }
};

/**
 * Calculate implied volatility using Newton-Raphson method
 * @param {number} price - Option market price
 * @param {number} spot - Current price of the underlying
 * @param {number} strike - Strike price of the option
 * @param {number} timeToExpiry - Time to expiry in years
 * @param {number} interestRate - Risk-free interest rate
 * @param {string} type - Option type: 'call' or 'put'
 * @returns {number} Implied volatility
 */
export function calculateImpliedVol(price, spot, strike, timeToExpiry, interestRate = 0.05, type = 'call') {
  if (price <= 0 || timeToExpiry <= 0) {
    return 0;
  }
  
  // Initial guess
  let vol = 0.3;
  const MAX_ITERATIONS = 100;
  const PRECISION = 0.00001;
  
  for (let i = 0; i < MAX_ITERATIONS; i++) {
    const modelPrice = blackScholes.price(spot, strike, timeToExpiry, vol, interestRate, type);
    const diff = price - modelPrice;
    
    if (Math.abs(diff) < PRECISION) {
      break;
    }
    
    const vega = blackScholes.vega(spot, strike, timeToExpiry, vol, interestRate) / 0.01;
    if (Math.abs(vega) < 1e-10) break;
    
    vol = vol + diff / vega;
    
    // Cap volatility to reasonable bounds
    vol = Math.max(0.001, Math.min(vol, 5));
  }
  
  return vol;
}

/**
 * Calculate days to expiry from a date string
 * @param {string} expiryDate - Date string (format: "DD/MM/YYYY")
 * @returns {number} Days to expiry
 */
export function calculateDaysToExpiry(expiryDate) {
  if (!expiryDate) return 0;
  
  // Parse the date (assuming DD/MM/YYYY format)
  const [day, month, year] = expiryDate.split('/');
  const expiry = new Date(year, month - 1, day);
  const today = new Date();
  
  // Calculate difference in days
  return Math.max(0, Math.ceil((expiry - today) / (1000 * 60 * 60 * 24)));
}

/**
 * Convert days to years for option pricing
 * @param {number} days - Number of days
 * @returns {number} Time in years
 */
export function daysToYears(days) {
  return days / 365;
}

/**
 * Calculate option greeks for a position
 * @param {Object} position - Option position object
 * @returns {Object} Calculated greeks
 */
export function calculateOptionGreeks(position) {
  const {
    strike = 0,
    underlying_price = 0,
    active_lots = 0,
    maturity_date = '',
    current_premium = 0,
    derivative_type = ''
  } = position;
  
  const isCall = derivative_type === 'VANILLA_CALL';
  const isPut = derivative_type === 'VANILLA_PUT';
  
  // If not an option, return zeroes
  if (!isCall && !isPut) {
    return {
      delta: 0,
      gamma: 0,
      vega: 0,
      theta: 0,
      premium: current_premium
    };
  }
  
  // Calculate days to expiry
  const daysToExpiry = calculateDaysToExpiry(maturity_date);
  const timeToExpiry = daysToYears(daysToExpiry);
  
  // Use Black-Scholes model
  const type = isCall ? 'call' : 'put';
  
  // If time to expiry is 0, return intrinsic values
  if (timeToExpiry <= 0) {
    return {
      delta: isCall ? (underlying_price > strike ? 1 : 0) : (underlying_price < strike ? -1 : 0),
      gamma: 0,
      vega: 0,
      theta: 0,
      premium: current_premium
    };
  }
  
  // Try to calculate implied volatility
  let impliedVol;
  try {
    impliedVol = calculateImpliedVol(
      current_premium, 
      underlying_price, 
      strike, 
      timeToExpiry, 
      0.05, 
      type
    );
  } catch (e) {
    // Default to reasonable value if calculation fails
    impliedVol = 0.3;
  }
  
  // Calculate the greeks
  const delta = blackScholes.delta(underlying_price, strike, timeToExpiry, impliedVol, 0.05, type);
  const gamma = blackScholes.gamma(underlying_price, strike, timeToExpiry, impliedVol, 0.05);
  const vega = blackScholes.vega(underlying_price, strike, timeToExpiry, impliedVol, 0.05);
  const theta = blackScholes.theta(underlying_price, strike, timeToExpiry, impliedVol, 0.05, type);
  
  // Scale by position size
  return {
    delta: delta * active_lots,
    gamma: gamma * active_lots,
    vega: vega * active_lots,
    theta: theta * active_lots,
    impliedVol,
    premium: current_premium,
    daysToExpiry
  };
}