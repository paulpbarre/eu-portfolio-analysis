/**
 * Enhanced data processing utilities with improved FX handling
 */

import { loadForwardCurves, getForwardRate, parseMaturityDate } from './forwardCurves';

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
 * @returns {Promise<Object>} - Processed portfolio data
 */
export const processPositionData = async (csvData) => {
  // Load forward curves at the start of processing
  await loadForwardCurves();
  const portfolioData = {};
  // Filter for EU-BUTTER and EU-SMP portfolios
  const euPositions = csvData.filter(row => row.portfolio === 'EU-BUTTER' || row.portfolio === 'EU-SMP');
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

    // Handle both PROPUK1 and EU portfolio naming conventions
    if (name === 'DIRECTIONAL' || name === 'DIRECTION') return 'DIRECTIONAL';
    if (name.includes('PRODUCT')) return 'PRODUCT';
    if (name.includes('EXCHANGE')) return 'EXCHANGE';
    if (name.endsWith('CALENDAR')) return 'CALENDAR';
    if (name.endsWith('VOL') || name === 'VOLATILITY') return 'VOL';

    console.log('Unknown book type:', name);
    return null;
  };

  // First pass: organize trading positions
  euPositions.forEach(position => {
    const { portfolio, product_name, contract_month, maturity_date, active_lots, Delta_inlots, current_premium,
            subportfolio, settle_price, transaction_date, exe_type } = position;

    if (!subportfolio || !product_name || !portfolio) return;

    // For most products, require contract_month
    // For FX products, they may only have maturity_date
    const isFxProduct = product_name === 'NZDUSD' || product_name === 'EURUSD' || product_name === 'CME EURUSD';
    if (!isFxProduct && !contract_month) return;
    if (isFxProduct && !maturity_date && !contract_month) return;

    // Note: We don't skip expired FX positions as they still contribute to MTM

    // Use maturity_date for FX products if available
    const monthKey = isFxProduct && maturity_date
      ? `MAT.${maturity_date}`
      : contract_month;

    // Create a composite key that includes parent portfolio to separate EU-BUTTER and EU-SMP
    const compositeKey = `${portfolio}:${subportfolio?.trim()}`;
    const exactBookType = compositeKey;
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
  euPositions.forEach(position => {
    let {
      portfolio,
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

    if (!product_name || !subportfolio || !portfolio) return;

    // Note: We don't skip expired FX positions as they still contribute to MTM
    const isFxProduct = product_name === 'NZDUSD' || product_name === 'EURUSD' || product_name === 'CME EURUSD';

    // Create a composite key that includes parent portfolio to separate EU-BUTTER and EU-SMP
    const compositeKey = `${portfolio}:${subportfolio}`;

    if (!portfolioData[compositeKey]) {
      portfolioData[compositeKey] = {
        parentPortfolio: portfolio, // Track parent portfolio (EU-BUTTER or EU-SMP)
        subportfolioName: subportfolio, // Track the original subportfolio name
        products: new Set(),
        positions: {},
        mtm: 0,
        productMtm: {}
      };
    }

    portfolioData[compositeKey].products.add(product_name);

    // Handle FX products with maturity_date
    const monthKey = isFxProduct && maturity_date
      ? `MAT.${maturity_date}`
      : contract_month || '';

    if (!portfolioData[compositeKey].positions[monthKey]) {
      portfolioData[compositeKey].positions[monthKey] = {};
    }
    if (!portfolioData[compositeKey].positions[monthKey][product_name]) {
      portfolioData[compositeKey].positions[monthKey][product_name] = {
        lots: 0,
        pnl: 0,
        Delta_inlots: 0,
        Delta_MT: 0,
        gamma: 0,
        vega: 0,
        theta: 0,
        settlePrice: parseFloat(settle_price) || null,
        WAPrice: null,    
        OpenMTM: null,
        maturityDate: maturity_date // Store maturity date for forward rate lookup
      };
    }    

    const currentPosition = portfolioData[compositeKey].positions[monthKey][product_name];

    // Different logic based on book type and product type
    const isVolBook = subportfolio?.endsWith('VOL') || subportfolio?.toUpperCase() === 'VOLATILITY';
    if (isVolBook) {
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

    const mtmValue = parseFloat(mtm) || 0;
    portfolioData[compositeKey].mtm += mtmValue;

    // Debug logging for EXCHANGESPREAD
    if (subportfolio === 'EXCHANGESPREAD') {
      console.log(`${compositeKey} position: ${product_name}, month: ${monthKey}, MTM: ${mtmValue}, Running total: ${portfolioData[compositeKey].mtm}`);
    }

    if (!portfolioData[compositeKey].productMtm[product_name]) {
      portfolioData[compositeKey].productMtm[product_name] = 0;
    }
    portfolioData[compositeKey].productMtm[product_name] += mtmValue;
  });

  // Final pass: Calculate weighted averages and open MTM
  for (const [subportfolioName, portfolio] of Object.entries(portfolioData)) {
    const bookCategory = getBookType(subportfolioName);
    
    for (const product_name of portfolio.products) {
      if (!tradingPnL[subportfolioName]?.[product_name]) continue;
  
      // Process each month separately
      for (const [monthKey, monthData] of Object.entries(tradingPnL[subportfolioName][product_name])) {
        if (monthData.positions.length === 0) continue;
  
        const monthPosition = portfolio.positions[monthKey]?.[product_name];
        if (!monthPosition) continue;
  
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
          let openMTM = (settlePrice - weightedAvgPrice) * lots * contractMultiplier;
          
          // For FX products, calculate MTM in the foreign currency then convert to USD
          const isFxProduct = product_name === 'NZDUSD' || product_name === 'EURUSD' || product_name === 'CME EURUSD';
          const isNonUsdProduct = ['NZ-MILK', 'EU-SMP-MA', 'EU-BUTTER-MA'].includes(product_name);
          
          if (isFxProduct || isNonUsdProduct) {
            // Extract maturity date from monthKey if it's a maturity month
            let maturityDateForRate = null;
            if (monthKey.startsWith('MAT.')) {
              maturityDateForRate = monthKey.substring(4); // Remove 'MAT.' prefix
            } else if (isNonUsdProduct) {
              // For commodity products, use the stored maturity_date from the position
              maturityDateForRate = monthPosition.maturityDate;
            }
            
            // Get forward rate for the maturity
            const forwardRate = await getForwardRate(product_name, maturityDateForRate);
            
            // Debug logging for currency conversion
            if (subportfolioName === 'SMPEXCHANGE' && isNonUsdProduct) {
              console.log(`Currency conversion for ${product_name} in ${monthKey}:`);
              console.log(`  - maturityDateForRate: ${maturityDateForRate}`);
              console.log(`  - forwardRate: ${forwardRate}`);
              console.log(`  - originalMTM: ${openMTM}`);
              console.log(`  - weightedAvgPrice: ${weightedAvgPrice}`);
              console.log(`  - settlePrice: ${settlePrice}`);
              console.log(`  - lots: ${lots}`);
            }
            
            // For direct FX products (EURUSD, NZDUSD), MTM is already in USD
            // For commodity products in foreign currency, convert to USD
            if (isNonUsdProduct) {
              const originalMTM = openMTM;
              openMTM = openMTM * forwardRate;
              
              // More debug logging
              if (subportfolioName === 'SMPEXCHANGE') {
                console.log(`After conversion: ${product_name} originalMTM=${originalMTM} * forwardRate=${forwardRate} = ${openMTM}`);
                
                // Check for invalid results
                if (isNaN(openMTM) || !isFinite(openMTM)) {
                  console.error(`INVALID MTM CALCULATION: ${originalMTM} * ${forwardRate} = ${openMTM}`);
                }
              }
            }
            
            // Store the forward rate used for reference
            monthPosition.forwardRate = forwardRate;
          }
          
          monthPosition.OpenMTM = Math.round(openMTM);
          
          // Final debug logging for SMPEXCHANGE
          if (subportfolioName === 'SMPEXCHANGE' && isNonUsdProduct) {
            console.log(`Final OpenMTM set: ${product_name} = ${monthPosition.OpenMTM}`);
          }
        }
      }
    }
  }

  // Convert Sets to Arrays before returning
  Object.values(portfolioData).forEach(subportfolio => {
    subportfolio.products = Array.from(subportfolio.products);
  });

  return portfolioData;
};