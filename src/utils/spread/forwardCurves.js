/**
 * Forward curve utilities for FX rate management
 */

import Papa from 'papaparse';

// Cache for forward curves data
let forwardCurvesCache = {
  EURUSD: null,
  NZDUSD: null,
  lastUpdated: null
};

/**
 * Load forward curves from CSV files
 * @returns {Promise<Object>} Forward curves data
 */
export const loadForwardCurves = async () => {
  // Return cached data if already loaded
  if (forwardCurvesCache.EURUSD && forwardCurvesCache.NZDUSD && !forwardCurvesCache.error) {
    return forwardCurvesCache;
  }

  try {
    // Load both curves in parallel
    const [eurResponse, nzdResponse] = await Promise.all([
      fetch('/data/daily/EURUSD_forward_curve.csv'),
      fetch('/data/daily/NZDUSD_forward_curve.csv')
    ]);

    if (!eurResponse.ok || !nzdResponse.ok) {
      console.error('Failed to load forward curve files:', eurResponse.status, nzdResponse.status);
      throw new Error('Failed to load forward curve files');
    }

    const [eurText, nzdText] = await Promise.all([
      eurResponse.text(),
      nzdResponse.text()
    ]);

    // Parse CSV data
    const eurData = Papa.parse(eurText, { header: true, dynamicTyping: true });
    const nzdData = Papa.parse(nzdText, { header: true, dynamicTyping: true });

    // Process and structure the data
    const eurCurve = processForwardCurveData(eurData.data);
    const nzdCurve = processForwardCurveData(nzdData.data);

    // Only update cache if we got valid data
    if (eurCurve && nzdCurve) {
      forwardCurvesCache = {
        EURUSD: eurCurve,
        NZDUSD: nzdCurve,
        lastUpdated: new Date(),
        error: false
      };
    } else {
      throw new Error('Invalid forward curve data');
    }

    return forwardCurvesCache;
  } catch (error) {
    console.error('Error loading forward curves:', error);
    // Set error flag but keep any existing data
    forwardCurvesCache.error = true;
    return forwardCurvesCache;
  }
};

/**
 * Process forward curve data into usable structure
 * @param {Array} rawData - Raw CSV data
 * @returns {Object} Processed forward curve
 */
const processForwardCurveData = (rawData) => {
  if (!rawData || rawData.length === 0) return null;

  // Filter out empty rows
  const validData = rawData.filter(row => row.date && Object.keys(row).length > 1);
  if (validData.length === 0) return null;

  // Get the latest row (assuming sorted by date)
  const latestRow = validData[validData.length - 1];
  
  // Extract tenor points and rates
  const tenorPoints = {};
  const tenorOrder = [];
  
  Object.entries(latestRow).forEach(([key, value]) => {
    if (key !== 'date' && value !== null && value !== undefined && !isNaN(value)) {
      tenorPoints[key] = parseFloat(value);
      tenorOrder.push(key);
    }
  });

  // Sort tenors by month number
  tenorOrder.sort((a, b) => {
    const monthA = parseInt(a.replace('M', ''));
    const monthB = parseInt(b.replace('M', ''));
    return monthA - monthB;
  });

  // Validate we have data
  if (Object.keys(tenorPoints).length === 0) {
    return null;
  }

  return {
    date: latestRow.date,
    spot: tenorPoints['1M'] || tenorPoints[tenorOrder[0]] || 1.0, // Use 1M or first available tenor
    tenorPoints,
    tenorOrder,
    getRate: (monthsForward) => {
      // Direct lookup - no interpolation needed
      const key = `${monthsForward}M`;
      const rate = tenorPoints[key];
      
      if (!rate) {
        // If we don't have that exact month, use the closest available
        const maxMonths = Math.max(...tenorOrder.map(t => parseInt(t.replace('M', ''))));
        if (monthsForward > maxMonths) {
          // Beyond the curve, use the last available point
          const lastKey = `${maxMonths}M`;
          return tenorPoints[lastKey] || tenorPoints['1M'] || 1.0;
        }
        // Otherwise use spot rate
        return tenorPoints['1M'] || 1.0;
      }
      
      return rate;
    }
  };
};

/**
 * Calculate months forward from today to contract maturity
 * @param {Date} today - Current date
 * @param {Date} maturity - Contract maturity date
 * @returns {number} Number of months forward (1M, 2M, etc.)
 */
export const monthsBetweenDates = (today, maturity) => {
  // If maturity is in the current month or past, use spot (1M)
  if (maturity <= today) {
    return 1;
  }
  
  const yearDiff = maturity.getFullYear() - today.getFullYear();
  const monthDiff = maturity.getMonth() - today.getMonth();
  const totalMonths = yearDiff * 12 + monthDiff;
  
  // If we're in the same month but maturity is later in the month, still use 1M
  if (totalMonths === 0) {
    return 1;
  }
  
  // For future months, add 1 because 1M represents the first forward month
  return Math.max(1, totalMonths + 1);
};

/**
 * Parse maturity date string in DD/MM/YYYY format or contract month format
 * @param {string} dateStr - Date string or contract month (e.g., "May24", "JUN2024")
 * @returns {Date|null} Parsed date
 */
export const parseMaturityDate = (dateStr) => {
  if (!dateStr || dateStr === '########') return null;
  
  try {
    // Handle DD/MM/YYYY format
    if (dateStr.includes('/')) {
      const [day, month, year] = dateStr.split('/');
      return new Date(year, month - 1, day);
    }
    
    // Handle contract month formats (e.g., "May24", "MAY24", "MAY2024")
    const monthNames = {
      'JAN': 0, 'FEB': 1, 'MAR': 2, 'APR': 3, 'MAY': 4, 'JUN': 5,
      'JUL': 6, 'AUG': 7, 'SEP': 8, 'OCT': 9, 'NOV': 10, 'DEC': 11
    };
    
    // Try to match month + year pattern
    const contractMatch = dateStr.toUpperCase().match(/^([A-Z]{3})(\d{2,4})$/);
    if (contractMatch) {
      const monthName = contractMatch[1];
      const yearStr = contractMatch[2];
      
      if (monthNames.hasOwnProperty(monthName)) {
        const month = monthNames[monthName];
        let year = parseInt(yearStr);
        
        // Convert 2-digit year to 4-digit
        if (year < 100) {
          year = year < 50 ? 2000 + year : 1900 + year;
        }
        
        // Return last day of the contract month
        return new Date(year, month + 1, 0);
      }
    }
    
    // Fallback to standard date parsing
    return new Date(dateStr);
  } catch (error) {
    console.error(`Error parsing maturity date: ${dateStr}`, error);
    return null;
  }
};


/**
 * Get forward rate for a specific product and maturity
 * @param {string} product - Product name (e.g., 'EURUSD', 'NZDUSD')
 * @param {string} maturityDate - Maturity date string
 * @returns {number} Forward rate
 */
export const getForwardRate = async (product, maturityDate) => {
  // Ensure curves are loaded
  if (!forwardCurvesCache.EURUSD || !forwardCurvesCache.NZDUSD) {
    await loadForwardCurves();
  }

  // Determine currency pair
  let currencyPair = null;
  if (product === 'EURUSD' || product === 'CME EURUSD' || 
      product === 'EU-SMP-MA' || product === 'EU-BUTTER-MA') {
    currencyPair = 'EURUSD';
  } else if (product === 'NZDUSD' || product === 'NZ-MILK') {
    currencyPair = 'NZDUSD';
  } else {
    // USD products don't need FX conversion
    return 1.0;
  }

  const curve = forwardCurvesCache[currencyPair];
  
  if (!curve || curve.error || !curve.tenorPoints) {
    // Fallback to default spot rates
    console.warn(`Forward curve not available for ${currencyPair}, using default rates`);
    return currencyPair === 'EURUSD' ? 1.08 : 0.61;
  }

  // Parse maturity date
  const maturity = parseMaturityDate(maturityDate);
  
  if (!maturity) {
    // No valid maturity, use spot rate
    return curve.spot;
  }

  // Calculate months to maturity
  const today = new Date();
  const monthsToMaturity = monthsBetweenDates(today, maturity);

  // Get rate for the specific month
  const rate = curve.getRate(monthsToMaturity);
  
  return rate;
};

/**
 * Get all forward rates for display/debugging
 * @returns {Object} Current forward curves cache
 */
export const getForwardCurvesCache = () => forwardCurvesCache;