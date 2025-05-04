/**
 * Enhanced data processing utilities with improved FX handling
 */

// Product name mapping for display
export const productNameMap = {
  'US-NFDM': 'US NFDM',
  'US-WHEY': 'US WHEY',
  'US-BUTTER': 'US BTR',
  'US-CHEESE': 'US CHEESE',
  'NZ-MILK': 'NZ MKP',
  'EU-SMP-MA': 'EU SMP',
  'EU-BUTTER-MA': 'EU BTR',
  'EU-WHEY': 'EU WHEY',
  'CME EURUSD': 'EUR/USD',
  'EURUSD': 'EUR/USD',
  'NZDUSD': 'NZD/USD'
};

/**
 * Get the normalized portfolio type from the name
 * @param {string} subportfolio - Subportfolio name
 * @returns {string} - Normalized portfolio type
 */
export const getNormalizedPortfolioType = (subportfolio) => {
  const name = subportfolio?.trim().toUpperCase();
  if (!name) return '';

  if (name === 'DIRECTIONAL') return 'DIRECTIONAL';
  if (name.includes('PRODUCT')) return 'PRODUCT';
  if (name.includes('EXCHANGE')) return 'EXCHANGE';
  if (name.endsWith('CALENDAR')) return 'CALENDAR';
  if (name.endsWith('VOL')) return 'VOL';
  
  return '';
};

/**
 * Format a month from MMM.YY to a more readable format
 * @param {string} month - Month in format MMM.YY
 * @returns {string} - Formatted month
 */
export const getFormattedMonth = (month) => {
  if (!month) return '';

  if (month.startsWith('MAT.')) {
    return month.replace('MAT.', 'Maturity: ');
  }

  const parts = month.split('.');
  if (parts.length !== 2) return month;

  const monthName = parts[0];
  const year = parts[1];

  // Use month abbreviation with proper capitalization
  const monthAbbreviations = {
    'JAN': 'Jan', 'FEB': 'Feb', 'MAR': 'Mar', 'APR': 'Apr', 
    'MAY': 'May', 'JUN': 'Jun', 'JUL': 'Jul', 'AUG': 'Aug', 
    'SEP': 'Sep', 'OCT': 'Oct', 'NOV': 'Nov', 'DEC': 'Dec'
  };

  const formattedMonth = monthAbbreviations[monthName.toUpperCase()] || monthName;
  return `${formattedMonth}-${year}`;
};

/**
 * Get a numeric value for a month string for sorting
 * @param {string} monthStr - Month string
 * @returns {number} - Numeric value for sorting
 */
export const getMonthValue = (monthStr) => {
  if (!monthStr) return 0;
  
  // Special case for maturity dates
  if (monthStr.startsWith('MAT.')) {
    const dateParts = monthStr.replace('MAT.', '').split('/');
    if (dateParts.length === 3) {
      return new Date(dateParts[2], dateParts[1] - 1, dateParts[0]).getTime();
    }
    return 0;
  }
  
  const months = {
    'JAN': 1, 'FEB': 2, 'MAR': 3, 'APR': 4, 'MAY': 5, 'JUN': 6,
    'JUL': 7, 'AUG': 8, 'SEP': 9, 'OCT': 10, 'NOV': 11, 'DEC': 12
  };
  
  const parts = monthStr.split('.');
  if (parts.length !== 2) return 0;
  
  const month = parts[0].toUpperCase();
  const year = parseInt('20' + parts[1]);

  return (year * 100) + (months[month] || 0);
};

/**
 * Get the contract multiplier for MT conversion
 * @param {string} product - Product name
 * @returns {number} - Contract multiplier
 */
export const getMTConversion = (product) => {
  switch(product) {
    case 'US-NFDM':
    case 'US-WHEY':
      return 19.958;
    case 'US-BUTTER':
    case 'US-CHEESE':  
      return 9.072;
    case 'NZ-MILK':
      return 10;
    case 'EU-SMP-MA':
    case 'EU-BUTTER-MA':
    case 'EU-WHEY':
      return 5;
    default:
      return 1;
  }
};

/**
 * Process raw CSV data into structured portfolio data
 * @param {Array} csvData - Raw CSV data rows
 * @returns {Object} - Processed portfolio data
 */
export const processPositionData = (csvData) => {
  const portfolioData = {};
  const uk1Positions = csvData.filter(row => row.portfolio === 'PROPUK1');
  const tradingPnL = {};

  /**
   * Check if a date string is before today
   * @param {string} dateStr - Date string in DD/MM/YYYY format
   * @returns {boolean} - True if date is before today
   */
  const isDateExpired = (dateStr) => {
    if (!dateStr || dateStr === '########') return false;
    
    try {
      // Parse DD/MM/YYYY format
      if (dateStr.includes('/')) {
        const [day, month, year] = dateStr.split('/');
        const date = new Date(year, month - 1, day);
        const today = new Date();
        today.setHours(0, 0, 0, 0); // Set to beginning of day
        return date < today;
      }
      return false;
    } catch (error) {
      console.error(`Error parsing date: ${dateStr}`, error);
      return false;
    }
  };

  /**
   * Get contract multiplier for notional value calculations
   * @param {string} product_name - Product name
   * @returns {number} - Contract multiplier
   */
  const getContractMultiplier = (product_name) => {
    switch(product_name) {
      case 'US-NFDM':
      case 'US-WHEY':
        return 440;
      case 'US-BUTTER':
        return 200;
      case 'US-CHEESE':  
        return 20000;    
      case 'US-CLASS III':
        return 2000;
      case 'NZ-MILK':
        return 6000;
      case 'EU-SMP-MA':
      case 'EU-BUTTER-MA':
      case 'EU-WHEY':
        return 5;
      case 'CME EURUSD':
        return 125000;
      default:
        return 1;
    }
  }; 

  /**
   * Format price based on product type
   * @param {number} price - Raw price
   * @param {string} productName - Product name
   * @returns {number} - Formatted price
   */
  const formatPrice = (price, productName) => {
    if (!price) return null;
    
    // For CME EURUSD, show 4 decimals
    if (productName === 'CME EURUSD') {
      return Number((Math.round(price * 10000) / 10000).toFixed(4));
    }
    
    // For US-CHEESE, show 3 decimals
    if (productName === 'US-CHEESE') {
      return Number((Math.round(price * 1000) / 1000).toFixed(3));
    }
    
    // For other US products, NZ-MILK, and FX products, show 2 decimals
    if (productName === 'NZ-MILK' || 
        productName.startsWith('US-') || 
        productName === 'EURUSD' || 
        productName === 'NZDUSD') {
      return Number((Math.round(price * 100) / 100).toFixed(2));
    }
    
    // For all others, round to integer
    return Math.round(price);
  };

  /**
   * Get the book type from the subportfolio name
   * @param {string} subportfolio - Subportfolio name
   * @returns {string} - Book type
   */
  const getBookType = (subportfolio) => {
    const name = subportfolio?.trim().toUpperCase();
    if (!name) return null;
  
    if (name === 'DIRECTIONAL') return 'DIRECTIONAL';
    if (name.includes('PRODUCT')) return 'PRODUCT';
    if (name.includes('EXCHANGE')) return 'EXCHANGE';
    if (name.endsWith('CALENDAR')) return 'CALENDAR';
    if (name.endsWith('VOL')) return 'VOL';
    
    console.log('Unknown book type:', name);
    return null;
  };

  // First pass: organize trading positions
  uk1Positions.forEach(position => {
    const { product_name, contract_month, maturity_date, active_lots, Delta_inlots, current_premium, 
            subportfolio, settle_price, transaction_date, exe_type } = position;
    
    if (!subportfolio || !product_name) return;
    
    // For most products, require contract_month
    // For FX products, they may only have maturity_date
    const isFxProduct = product_name === 'NZDUSD' || product_name === 'EURUSD' || product_name === 'CME EURUSD';
    if (!isFxProduct && !contract_month) return;
    if (isFxProduct && !maturity_date && !contract_month) return;
    
    // For FX products, skip expired positions
    if (isFxProduct && maturity_date && isDateExpired(maturity_date)) {
      console.log(`Skipping expired FX position: ${product_name} maturity ${maturity_date}`);
      return;
    }
    
    // Use maturity_date for FX products if available
    const monthKey = isFxProduct && maturity_date
      ? `MAT.${maturity_date}`
      : contract_month;
    
    const exactBookType = subportfolio?.trim();
    const bookCategory = getBookType(subportfolio);

    if (!exactBookType || !bookCategory) return;

    const price = parseFloat(current_premium);
    
    // Use active_lots for FX products, Delta_inlots for others
    const lots = isFxProduct 
      ? parseInt(active_lots)
      : (!isNaN(parseFloat(Delta_inlots)) ? parseFloat(Delta_inlots) : parseInt(active_lots));
    
    const settlePrice = parseFloat(settle_price);

    if (isNaN(price) || isNaN(lots)) return;

    if (!tradingPnL[exactBookType]) {
        tradingPnL[exactBookType] = {};
    }
    if (!tradingPnL[exactBookType][product_name]) {
        tradingPnL[exactBookType][product_name] = {};
    }
    if (!tradingPnL[exactBookType][product_name][monthKey]) {
        tradingPnL[exactBookType][product_name][monthKey] = {
            positions: [],
            totalLots: 0,
            settlePrice: null
        };
    }

    tradingPnL[exactBookType][product_name][monthKey].positions.push({
      price,
      lots,
      settlePrice,
      product_name,
      contract_month: monthKey,
      transaction_date,
      execution_broker: exe_type === 'INTERNAL' ? 'INTERNAL' : 'EXTERNAL' 
    });
    tradingPnL[exactBookType][product_name][monthKey].totalLots += lots;
    tradingPnL[exactBookType][product_name][monthKey].settlePrice = settlePrice;
  });

  const calculateWeightedAverage = (positions) => {
    if (!positions || positions.length === 0) return null;
      
    const productName = positions[0].product_name;
    const monthKey = positions[0].contract_month;
    
    // Helper function to parse dates consistently
    const parseTradeDate = (dateStr) => {
      try {
        if (dateStr === '########') {
          return new Date(0);
        }
        if (dateStr.includes('/')) {
          const [day, month, year] = dateStr.split('/');
          return new Date(year, month - 1, day);
        }
        return new Date(dateStr);
      } catch (error) {
        console.error(`Error parsing date: ${dateStr}`, error);
        return new Date(0);
      }
    };    
  
    // Sort function for same-day trades
    const sortTrades = (a, b) => {
      const dateA = parseTradeDate(a.transaction_date);
      const dateB = parseTradeDate(b.transaction_date);
      
      // Handle same-day trades
      if (dateA.getTime() === dateB.getTime()) {
        const isInternalA = a.execution_broker === "INTERNAL";
        const isInternalB = b.execution_broker === "INTERNAL";
        
        if (isInternalA && !isInternalB) return 1;
        if (!isInternalA && isInternalB) return -1;
        
        return positions.indexOf(a) - positions.indexOf(b);
      }
      return dateA - dateB;
    };
  
    // Split and sort positions
    const buys = positions.filter(pos => pos.lots > 0).sort(sortTrades);
    const sells = positions.filter(pos => pos.lots < 0).sort(sortTrades);
  
    const totalLots = positions.reduce((sum, pos) => sum + pos.lots, 0);

    if (totalLots === 0) return null;
  
    if (totalLots > 0) {
      // Process long position (FIFO logic)
      let remainingBuys = [...buys];
      
      // Match sells against buys
      for (const sell of sells) {
        let remainingSellLots = Math.abs(sell.lots);
        while (remainingSellLots > 0 && remainingBuys.length > 0) {
          const buy = remainingBuys[0];
          const lotsToMatch = Math.min(buy.lots, remainingSellLots);
          
          buy.lots -= lotsToMatch;
          remainingSellLots -= lotsToMatch;
          
          if (buy.lots === 0) {
            remainingBuys.shift();
          }
        }
      }
  
      // Calculate weighted average of remaining buys
      let totalValue = 0;
      let totalRemainingLots = 0;
      
      remainingBuys.forEach(buy => {
        totalValue += buy.price * buy.lots;
        totalRemainingLots += buy.lots;
      });
  
      return totalRemainingLots > 0 ? totalValue / totalRemainingLots : null;
      
    } else {
      // Process short position (FIFO logic)
      let remainingSells = [...sells];
      
      // Match buys against sells
      for (const buy of buys) {
        let remainingBuyLots = buy.lots;
        while (remainingBuyLots > 0 && remainingSells.length > 0) {
          const sell = remainingSells[0];
          const lotsToMatch = Math.min(Math.abs(sell.lots), remainingBuyLots);
          
          sell.lots += lotsToMatch;
          remainingBuyLots -= lotsToMatch;
          
          if (sell.lots === 0) {
            remainingSells.shift();
          }
        }
      }
  
      // Calculate weighted average of remaining sells
      let totalValue = 0;
      let totalRemainingLots = 0;
      
      remainingSells.forEach(sell => {
        totalValue += sell.price * Math.abs(sell.lots);
        totalRemainingLots += Math.abs(sell.lots);
      });
  
      return totalRemainingLots > 0 ? totalValue / totalRemainingLots : null;
    }
  };

  // Second pass: Build portfolio data and calculate metrics
  uk1Positions.forEach(position => {
    let {
      subportfolio,
      product_name,
      contract_month,
      maturity_date,
      active_lots,
      'mtm-usd': mtm,
      Delta_MT,
      gamma,
      vega,
      theta,
      Delta_inlots,
      settle_price
    } = position;

    if (!product_name || !subportfolio) return;
    
    // For FX products, skip expired positions
    const isFxProduct = product_name === 'NZDUSD' || product_name === 'EURUSD' || product_name === 'CME EURUSD';
    if (isFxProduct && maturity_date && isDateExpired(maturity_date)) {
      return;
    }

    if (!portfolioData[subportfolio]) {
      portfolioData[subportfolio] = {
        products: new Set(),
        positions: {},
        mtm: 0,
        productMtm: {}
      };
    }

    portfolioData[subportfolio].products.add(product_name);

    // Handle FX products with maturity_date
    const monthKey = isFxProduct && maturity_date
      ? `MAT.${maturity_date}`
      : contract_month || '';

    if (!portfolioData[subportfolio].positions[monthKey]) {
      portfolioData[subportfolio].positions[monthKey] = {};
    }
    if (!portfolioData[subportfolio].positions[monthKey][product_name]) {
      portfolioData[subportfolio].positions[monthKey][product_name] = {
        lots: 0,
        pnl: 0,
        Delta_inlots: 0,
        Delta_MT: 0,
        gamma: 0,
        vega: 0,
        theta: 0,
        settlePrice: parseFloat(settle_price) || null,
        WAPrice: null,    
        OpenMTM: null      
      };
    }    

    const currentPosition = portfolioData[subportfolio].positions[monthKey][product_name];

    // Different logic based on book type and product type
    if (subportfolio?.endsWith('VOL')) {
      // For VOL books, we always use Delta_inlots/Greeks
      currentPosition.Delta_inlots += parseFloat(Delta_inlots) || 0;
      currentPosition.gamma += parseFloat(gamma) || 0;
      currentPosition.vega += parseFloat(vega) || 0;
      currentPosition.theta += parseFloat(theta) || 0;
    } else if (isFxProduct) {
      // For FX products in non-VOL books, use active_lots
      const fxLots = parseInt(active_lots) || 0;
      currentPosition.lots += fxLots;
      currentPosition.Delta_inlots += fxLots; // Keep Delta_inlots in sync
    } else {
      // For other products in non-VOL books, use Delta_inlots when available
      const lotValue = parseFloat(Delta_inlots);
      if (!isNaN(lotValue)) {
        currentPosition.lots += lotValue;
        currentPosition.Delta_inlots += lotValue;
      } else {
        // Fallback to active_lots
        const activeLots = parseInt(active_lots) || 0;
        currentPosition.lots += activeLots;
        currentPosition.Delta_inlots += activeLots;
      }
    }

    // Add Delta_MT accumulation for all books
    currentPosition.Delta_MT += parseFloat(Delta_MT) || 0;

    currentPosition.pnl += parseFloat(mtm) || 0;
    currentPosition.settlePrice = parseFloat(settle_price) || currentPosition.settlePrice;

    portfolioData[subportfolio].mtm += parseFloat(mtm) || 0;
    if (!portfolioData[subportfolio].productMtm[product_name]) {
      portfolioData[subportfolio].productMtm[product_name] = 0;
    }
    portfolioData[subportfolio].productMtm[product_name] += parseFloat(mtm) || 0;
  });

  // Final pass: Calculate weighted averages and open MTM
  Object.entries(portfolioData).forEach(([subportfolioName, portfolio]) => {
    const bookCategory = getBookType(subportfolioName);
    
    portfolio.products.forEach(product_name => {
      if (!tradingPnL[subportfolioName]?.[product_name]) return;
  
      // Process each month separately
      Object.entries(tradingPnL[subportfolioName][product_name]).forEach(([monthKey, monthData]) => {
        if (monthData.positions.length === 0) return;
  
        const monthPosition = portfolio.positions[monthKey]?.[product_name];
        if (!monthPosition) return;
  
        // Calculate weighted average using FIFO for this specific month
        const monthPositions = monthData.positions;
        const weightedAvgPrice = calculateWeightedAverage(monthPositions);
        const settlePrice = monthData.settlePrice;
        
        // Get the appropriate lots value for MTM calculation
        const lots = monthPosition.lots;
  
        if (weightedAvgPrice !== null && settlePrice !== null && lots !== 0) {
          // Standard calculation for all products including FX
          monthPosition.WAPrice = formatPrice(weightedAvgPrice, product_name);
          
          // Calculate OpenMTM using the same formula for all products
          const contractMultiplier = getContractMultiplier(product_name);
          monthPosition.OpenMTM = Math.round((settlePrice - weightedAvgPrice) * lots * contractMultiplier);
        }

        if (product_name === 'CME EURUSD') {
          // For CME EURUSD futures, use futures-specific calculation
          const contractMultiplier = getContractMultiplier(product_name);
          monthPosition.OpenMTM = Math.round((settlePrice - weightedAvgPrice) * lots * contractMultiplier);
        }
      });
    });
  });

  // Convert Sets to Arrays before returning
  Object.values(portfolioData).forEach(subportfolio => {
    subportfolio.products = Array.from(subportfolio.products);
  });

  return portfolioData;
};