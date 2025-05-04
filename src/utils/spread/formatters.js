/**
 * Enhanced formatting utilities with improved FX handling
 */
import { monthMap, monthNames } from './constants';

/**
 * Get the normalized portfolio type based on the portfolio name
 * @param {string} name - Portfolio name
 * @returns {string} - Normalized portfolio type
 */
export const getNormalizedPortfolioType = (name) => {
  if (!name) return '';  // Return empty string if name is undefined or null
  
  const normalizedName = name.trim().toUpperCase();
  if (normalizedName === 'DIRECTIONAL') return 'DIRECTIONAL';
  if (normalizedName.endsWith('VOL')) return 'VOL';
  if (normalizedName.endsWith('CALENDAR')) return 'CALENDAR';
  if (normalizedName.includes('PRODUCT')) return 'PRODUCT';
  if (normalizedName.includes('EXCHANGE')) return 'EXCHANGE';
  return '';
};

/**
 * Calculate the numeric month value for sorting purposes
 * @param {string} monthCode - Month code (e.g., 'H24', 'H.24', 'MAT.12/02/2025', 'U25.U25')
 * @returns {number} - Numeric value for sorting
 */
export const getMonthValue = (monthCode) => {
  if (!monthCode) return 0;
  
  if (monthCode.startsWith('MAT.')) {
    // Handle maturity date format (DD/MM/YYYY)
    const datePart = monthCode.slice(4);
    if (!datePart.includes('/')) return 0;
    
    const [day, month, year] = datePart.split('/');
    return (parseInt(year) * 12) + parseInt(month);
  }
  
  // Handle both formats: H24, H.24, and special case U25.U25
  let month, year;
  
  if (monthCode.includes('.')) {
    // Format with dot
    const parts = monthCode.split('.');
    
    // Special case for repeated month codes (U25.U25)
    if (parts.length === 2 && parts[0] === parts[1]) {
      if (parts[0].length < 2) return 0;
      month = parts[0].slice(0, 1);
      year = parseInt(parts[0].slice(1));
    }
    // Regular case (H.24)
    else if (parts.length === 2) {
      month = parts[0];
      year = parseInt(parts[1]);
    } 
    else {
      return 0;
    }
  } else {
    // Format without dot (like H24)
    if (monthCode.length < 2) return 0;
    month = monthCode.slice(0, 1);
    year = parseInt(monthCode.slice(1));
  }
  
  // Use month map to get the correct month number (1-12)
  const monthNum = monthMap[month.toUpperCase()] || 0;
  
  // Calculate the sort value: year * 12 + month number
  return (year * 12) + monthNum;
};

/**
 * Format month code to display name
 * @param {string} monthCode - Month code (e.g., 'H24', 'H.24', 'MAT.12/02/2025', 'U25.U25')
 * @returns {string} - Formatted month name
 */
export const getFormattedMonth = (monthCode) => {
  if (!monthCode) return '';
  
  // Handle maturity date format (used by FX products)
  if (monthCode.startsWith('MAT.')) {
    return monthCode.slice(4); // Returns DD/MM/YYYY
  }
  
  // Handle repeated month codes like "U25.U25"
  if (monthCode.includes('.')) {
    const parts = monthCode.split('.');
    // If same month repeated (like U25.U25), just use one part
    if (parts.length === 2 && parts[0] === parts[1]) {
      if (parts[0].length < 2) return monthCode;
      const month = parts[0].slice(0, 1);
      const year = parts[0].slice(1);
      const monthName = monthNames[month.toUpperCase()] || month;
      return `${monthName} ${year}`;
    }
    // Normal case with different parts
    else if (parts.length === 2) {
      const month = parts[0];
      const year = parts[1];
      const monthName = monthNames[month.toUpperCase()] || month;
      return `${monthName} ${year}`;
    }
    return monthCode;
  } else {
    // Format without dot (like H24)
    if (monthCode.length < 2) return monthCode;
    const month = monthCode.slice(0, 1);
    const year = monthCode.slice(1);
    const monthName = monthNames[month.toUpperCase()] || month;
    return `${monthName} ${year}`;
  }
};

/**
 * Format a numeric value with appropriate decimals based on product
 * @param {number} value - Value to format
 * @param {number} decimals - Default number of decimals
 * @param {string} product - Product code to determine special formatting
 * @returns {string} - Formatted value as string
 */
export const formatNumber = (value, decimals = 2, product) => {
  if (value === null || value === undefined || isNaN(value) || value === 0) return '';
  
  // Special formatting for specific products
  if (product === 'CME EURUSD') {
    return Number(value).toFixed(4); // Show 4 decimal places for CME EURUSD
  } else if (product === 'US-CHEESE') {
    return Number(value).toFixed(3); // Show 3 decimal places for US-CHEESE
  } else if (product === 'NZ-MILK' || 
      product === 'NZDUSD' ||
      product === 'EURUSD' ||
      product?.startsWith('US-')) {
    return Number(value).toFixed(decimals);
  }
  
  // For integer values on other products, return without decimals
  if (Number.isInteger(value)) {
    return Math.round(value).toLocaleString();
  }
  
  // Otherwise use standard formatting with specified decimals
  return Number(value).toFixed(decimals);
};

/**
 * Get the volume multiplier based on product and portfolio type
 * @param {string} product - Product display name
 * @param {string} portfolioType - Type of portfolio
 * @param {string} subportfolio - Specific subportfolio name
 * @returns {number} - Multiplier for volume calculation
 */
export const getVolumeMultiplier = (product, portfolioType, subportfolio) => {
  const multipliers = {
    'EEX SMP': 5,
    'EEX BTR': 5,
    'EEX WHEY': 5,
    'SGX MKP': 10,
    'CME NFDM': 19.958064,
    'CME EUR/USD': 125000, 
    // FX products typically don't need multipliers
    'NZD/USD': 1,
    'EUR/USD': 1
  };

  if (multipliers[product]) {
    if (product.startsWith('EEX')) {
      return (subportfolio?.includes('DIRECTIONAL') || 
              subportfolio?.includes('CALENDAR') || 
              ['PRODUCT', 'EXCHANGE'].includes(portfolioType)) ? multipliers[product] : 1;
    } else {
      return ['PRODUCT', 'EXCHANGE'].includes(portfolioType) ? multipliers[product] : 1;
    }
  }
  
  return 1;
};