import React, { useState, useEffect, useRef } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from './ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import Papa from 'papaparse';
import { calculateBlack76 } from '../utils/blackScholes';
import { getForwardRate } from '../utils/spread/forwardCurves';

/**
 * Enhanced Dashboard component with better organization and more detailed analysis
 */
const EnhancedDashboard = ({ onDataLoaded, selectedFile, manifestUpdateTrigger }) => {
  // State for data and selections
  const [positions, setPositions] = useState([]);
  const [originalPositions, setOriginalPositions] = useState([]); // Store CSV data
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [selectedMonth, setSelectedMonth] = useState(null);
  const [greekProfile, setGreekProfile] = useState({});
  const [marketData, setMarketData] = useState(null);
  const [availableMonths, setAvailableMonths] = useState([]);
  
  // Ref to track last selected product for reset logic
  const lastSelectedProductRef = useRef(null);
  
  // Market data controls state
  const [spotPrice, setSpotPrice] = useState(100);
  const [interestRate, setInterestRate] = useState(0.03);
  const [volatilityOverride, setVolatilityOverride] = useState(0.20);
  const [euButterVol, setEuButterVol] = useState(0.22);
  const [euSmpVol, setEuSmpVol] = useState(0.17);
  const [usClass3Vol, setUsClass3Vol] = useState(0.22);
  const [usCheeseVol, setUsCheeseVol] = useState(0.22);
  const [usButterVol, setUsButterVol] = useState(0.15);
  const [usNfdmVol, setUsNfdmVol] = useState(0.14);
  const [usWheyVol, setUsWheyVol] = useState(0.20);
  const [nzMilkVol, setNzMilkVol] = useState(0.10);
  const [defaultVol, setDefaultVol] = useState(0.20);
  const [underlyingPriceAdjustment, setUnderlyingPriceAdjustment] = useState(0);
  
  // Display values for input fields
  const [interestRateDisplay, setInterestRateDisplay] = useState('3.0');
  const [volatilityDisplay, setVolatilityDisplay] = useState('22');
  const [priceAdjustmentDisplay, setPriceAdjustmentDisplay] = useState('0.0');
  
  // Helper function to get current volatility and label for selected product
  const getCurrentVolatilityInfo = () => {
    if (!selectedProduct) return { vol: defaultVol, label: 'Default Volatility (%)', setter: setDefaultVol };
    
    if (selectedProduct.includes('EU-BUTTER')) {
      return { vol: euButterVol, label: 'EU BUTTER Volatility (%)', setter: setEuButterVol };
    } else if (selectedProduct.includes('EU-SMP')) {
      return { vol: euSmpVol, label: 'EU SMP Volatility (%)', setter: setEuSmpVol };
    } else if (selectedProduct.includes('CLASS III')) {
      return { vol: usClass3Vol, label: 'US CLASS III Volatility (%)', setter: setUsClass3Vol };
    } else if (selectedProduct.includes('US-CHEESE')) {
      return { vol: usCheeseVol, label: 'US CHEESE Volatility (%)', setter: setUsCheeseVol };
    } else if (selectedProduct.includes('US-BUTTER')) {
      return { vol: usButterVol, label: 'US BUTTER Volatility (%)', setter: setUsButterVol };
    } else if (selectedProduct.includes('US-NFDM')) {
      return { vol: usNfdmVol, label: 'US NFDM Volatility (%)', setter: setUsNfdmVol };
    } else if (selectedProduct.includes('US-WHEY')) {
      return { vol: usWheyVol, label: 'US WHEY Volatility (%)', setter: setUsWheyVol };
    } else if (selectedProduct.includes('NZ-MILK')) {
      return { vol: nzMilkVol, label: 'NZ MILK Volatility (%)', setter: setNzMilkVol };
    } else {
      return { vol: defaultVol, label: 'Default Volatility (%)', setter: setDefaultVol };
    }
  };
  
  // Load data on component mount, when selected file changes, or when manifest is refreshed
  useEffect(() => {
    const loadData = async () => {
      try {
        // Use the selected file or fall back to default
        const fileToLoad = selectedFile || 'Position_and_PnL_Report.csv';
        const response = await fetch(`/data/daily/${fileToLoad}`);
        const posResponse = await response.text();
        const posResult = Papa.parse(posResponse, {
          header: true,
          dynamicTyping: true,
          skipEmptyLines: true
        });
        
        // Log data for debugging
        console.log('CSV Data:', posResult.data);
        
        // Filter VOL positions and only live positions from PROPUK1 portfolio
        const volPositions = posResult.data.filter(row => 
          row.portfolio && row.subportfolio && 
          row.portfolio === 'PROPUK1' &&  // Only PROPUK1 portfolio
          (row.subportfolio.toUpperCase().includes('VOL') || 
           (posResult.data.filter(r => r.subportfolio && r.subportfolio.toUpperCase().includes('VOL')).length === 0)) &&
          (row.is_live === true || row.is_live === 'TRUE' || row.is_live === 'True')
        );
        
        // Filter out expired positions (before May 1, 2025)
        const cutoffDate = new Date('2025-05-01');
        const activePositions = volPositions.filter(pos => {
          if (!pos.maturity_date) return true; // Keep if no date
          
          // Parse DD/MM/YYYY format
          const parts = pos.maturity_date.split('/');
          if (parts.length !== 3) return true; // Keep if invalid format
          
          const expiryDate = new Date(parts[2], parts[1] - 1, parts[0]); // Year, Month (0-indexed), Day
          return expiryDate >= cutoffDate; // Keep only positions expiring on or after May 1, 2025
        });
        
        console.log(`Filtered out ${posResult.data.length - activePositions.length} positions (non-live and expired)`);
        setPositions(activePositions);
        setOriginalPositions(activePositions); // Store original CSV data
        
        // Notify parent component
        if (onDataLoaded) {
          onDataLoaded(activePositions);
        }
        
        // Extract available months for filtering
        const months = [...new Set(activePositions
          .map(pos => pos.contract_month)
          .filter(Boolean))];
        setAvailableMonths(months);
        if (months.length > 0) {
          setSelectedMonth(months[0]);
        }
        
        // Set default product selection
        if (activePositions.length > 0) {
          const products = [...new Set(activePositions.map(p => p.product_name))];
          setSelectedProduct(products[0]);
        }
        
        // Use CSV data directly instead of recalculating
        // Only recalculate for EU products when custom volatilities are used
        
        // Calculate greek profiles using CSV data
        const profiles = processGreekProfiles(activePositions);
        setGreekProfile(profiles);
        
        // Try to load market data
        try {
          const marketResponse = await fetch('/market_data.json');
          if (marketResponse.ok) {
            const marketData = await marketResponse.json();
            setMarketData(marketData);
          } else {
            // Create default market data if file not found
            setMarketData({
              spot: 100,
              interestRate: 0.05,
              dividendYield: 0.02,
              volatility: 0.20
            });
          }
        } catch (error) {
          console.warn('Market data not available:', error);
        }
      } catch (error) {
        console.error('Error loading data:', error);
      }
    };
    
    loadData();
  }, [selectedFile, manifestUpdateTrigger]);
  
  // Reset to CSV data when product changes (but not when originalPositions changes)
  useEffect(() => {
    if (originalPositions.length > 0 && selectedProduct && lastSelectedProductRef.current !== selectedProduct) {
      console.log(`Product changed to ${selectedProduct}, resetting to CSV data`);
      lastSelectedProductRef.current = selectedProduct;
      setPositions(originalPositions);
      const profiles = processGreekProfiles(originalPositions);
      setGreekProfile(profiles);
      
      // Reset volatility display to the correct default for this product
      const volInfo = getCurrentVolatilityInfo();
      setVolatilityDisplay((volInfo.vol * 100).toFixed(0));
    }
  }, [selectedProduct]);

  // Calculate implied volatility using Black-Scholes formula
  const calculateImpliedVol = (premium, spot, strike, timeToExpiry, isCall, interestRate = 0.05) => {
    // Basic Newton-Raphson implementation for implied vol calculation
    let vol = 0.3; // Initial guess
    const ITERATIONS = 100;
    const PRECISION = 0.00001;
    
    for (let i = 0; i < ITERATIONS; i++) {
      const d1 = (Math.log(spot / strike) + (interestRate + vol * vol / 2) * timeToExpiry) / (vol * Math.sqrt(timeToExpiry));
      const d2 = d1 - vol * Math.sqrt(timeToExpiry);
      
      const price = isCall ? 
        (spot * Math.exp(-interestRate * timeToExpiry) * normCDF(d1) - strike * Math.exp(-interestRate * timeToExpiry) * normCDF(d2)) :
        (strike * Math.exp(-interestRate * timeToExpiry) * normCDF(-d2) - spot * Math.exp(-interestRate * timeToExpiry) * normCDF(-d1));
      
      const diff = premium - price;
      if (Math.abs(diff) < PRECISION) break;
      
      const vega = spot * Math.sqrt(timeToExpiry) * Math.exp(-d1 * d1 / 2) / Math.sqrt(2 * Math.PI);
      vol = vol + diff / vega;
    }
    
    return vol;
  };
  
  // Helper function for normal cumulative distribution
  const normCDF = (x) => {
    const t = 1 / (1 + 0.2316419 * Math.abs(x));
    const d = 0.3989423 * Math.exp(-x * x / 2);
    const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
    return x > 0 ? 1 - p : p;
  };
  
  // Calculate days to expiry from maturity date
  const calculateDaysToExpiry = (maturityDate) => {
    if (!maturityDate) return 0;
    const [day, month, year] = maturityDate.split('/');
    const expiry = new Date(year, month - 1, day);
    const today = new Date();
    return Math.max(0, Math.ceil((expiry - today) / (1000 * 60 * 60 * 24)));
  };
  
  // Recalculate Greeks for EU products using Black-76 model
  // Get contract multiplier for a product
  const getContractMultiplier = (productName) => {
    switch(productName) {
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

  const recalculateAllGreeks = async (positions, riskFreeRate = 0.04, priceAdjustmentPercent = 0) => {
    const updatedPositions = [];
    
    for (const pos of positions) {
      // Check if this position needs recalculation (has option data)
      if (pos.derivative_type && (pos.derivative_type === 'VANILLA_CALL' || pos.derivative_type === 'VANILLA_PUT') && 
          pos.strike && pos.underlying_price && pos.maturity_date) {
        const daysToExpiry = calculateDaysToExpiry(pos.maturity_date);
        const timeToExpiry = Math.max(daysToExpiry / 365, 0.001); // Minimum time to avoid division by zero
        
        if (timeToExpiry > 0) {
          const originalFuturesPrice = parseFloat(pos.underlying_price);
          // Apply price adjustment: -2% means multiply by 0.98
          const futuresPrice = originalFuturesPrice * (1 + priceAdjustmentPercent / 100);
          const strike = parseFloat(pos.strike);
          const signedLots = parseFloat(pos.active_lots) || 0;
          
          // Debug logging for EU-BUTTER-MA 7200 calls
          if (pos.product_name === 'EU-BUTTER-MA' && strike === 7200) {
            console.log('Processing EU-BUTTER-MA 7200 position:', {
              strike, 
              originalFuturesPrice, 
              adjustedFuturesPrice: futuresPrice,
              priceAdjustment: priceAdjustmentPercent + '%',
              signedLots, 
              originalPremium: pos.current_premium,
              maturityDate: pos.maturity_date
            });
          }
          
          // Use custom volatility if available, otherwise use product-specific overrides
          let customVol = parseFloat(pos.implied_volatility) || defaultVol;
          
          // Apply product-specific volatility overrides
          if (pos.product_name && pos.product_name.includes('EU-BUTTER')) {
            customVol = euButterVol;
          } else if (pos.product_name && pos.product_name.includes('EU-SMP')) {
            customVol = euSmpVol;
          } else if (pos.product_name && pos.product_name.includes('CLASS III')) {
            customVol = usClass3Vol;
          } else if (pos.product_name && pos.product_name.includes('US-CHEESE')) {
            customVol = usCheeseVol;
          } else if (pos.product_name && pos.product_name.includes('US-BUTTER')) {
            customVol = usButterVol;
          } else if (pos.product_name && pos.product_name.includes('US-NFDM')) {
            customVol = usNfdmVol;
          } else if (pos.product_name && pos.product_name.includes('US-WHEY')) {
            customVol = usWheyVol;
          } else if (pos.product_name && pos.product_name.includes('NZ-MILK')) {
            customVol = nzMilkVol;
          } else {
            customVol = defaultVol;
          }
          
          // Get the appropriate contract multiplier for this product
          const contractMultiplier = getContractMultiplier(pos.product_name);
          
          const greeks = calculateBlack76({
            futuresPrice,
            strike,
            timeToExpiry,
            volatility: customVol,
            riskFreeRate: riskFreeRate,
            isCall: pos.derivative_type === 'VANILLA_CALL',
            lots: 1 // Calculate per-lot Greeks first
          });
          
          // Apply position sizing: Greeks per lot * number of lots * position sign
          const positionDelta = greeks.delta * signedLots;
          const positionGamma = greeks.gamma * Math.abs(signedLots); // Gamma is always positive
          const positionVega = greeks.vega * signedLots * contractMultiplier; // Vega should maintain position sign and be scaled by contract size
          const positionTheta = greeks.theta * signedLots;
          
          // Calculate MTM in EUR: (original_premium - current_calculated_price) * contract_multiplier * abs(lots)
          // For short positions: if original_premium > current_price = profit (positive MTM)
          // For long positions: if current_price > original_premium = profit (positive MTM)
          const originalPremium = parseFloat(pos.current_premium) || 0;
          const pnlPerMT = signedLots < 0 ? 
            (originalPremium - greeks.price) :  // Short position: premium received - current value
            (greeks.price - originalPremium);   // Long position: current value - premium paid
          const mtmEur = pnlPerMT * contractMultiplier * Math.abs(signedLots);
          
          // Debug logging for MTM calculation
          if (pos.product_name === 'EU-BUTTER-MA' && strike === 7200) {
            console.log('MTM calculation for EU-BUTTER-MA 7200:', {
              originalPremium, 
              calculatedPrice: greeks.price,
              pnlPerMT, 
              contractMultiplier, 
              absLots: Math.abs(signedLots),
              mtmEur
            });
          }
          
          // Convert MTM and Greeks to USD using appropriate rates
          let mtmUsd = mtmEur;
          let vegaUsd = positionVega;
          let thetaUsd = positionTheta;
          if (pos.product_name && (pos.product_name.includes('EU-BUTTER') || pos.product_name.includes('EU-SMP'))) {
            // EU products: Convert EUR to USD using forward rate
            try {
              const forwardRate = await getForwardRate(pos.product_name, pos.maturity_date);
              mtmUsd = mtmEur * forwardRate;
              vegaUsd = positionVega * forwardRate; // Convert vega to USD
              thetaUsd = positionTheta * forwardRate; // Convert theta to USD
            } catch (error) {
              console.warn(`Failed to get forward rate for ${pos.product_name}, using EUR value:`, error);
            }
          } else {
            // US, NZ and other products: MTM is already in the correct currency
            // (assuming US products are in USD, NZ products handled separately if needed)
            mtmUsd = mtmEur; // For now, treat as USD
          }
          
          // Return updated position with recalculated Greeks and MTM in USD
          updatedPositions.push({
            ...pos,
            Delta_inlots: positionDelta,
            gamma: positionGamma,
            vega: vegaUsd,
            theta: thetaUsd,
            'mtm-usd': mtmUsd,
            calculatedPrice: greeks.price,
            usedVolatility: customVol,
            contractMultiplier: contractMultiplier
          });
        } else {
          // Return original position if time to expiry is invalid
          updatedPositions.push(pos);
        }
      } else {
        // Return original position if no recalculation needed
        updatedPositions.push(pos);
      }
    }
    
    return updatedPositions;
  };
  
  // Process positions to calculate greek profiles
  const processGreekProfiles = (positions) => {
    const profiles = {};
    
    positions.forEach(pos => {
      if (!profiles[pos.product_name]) {
        profiles[pos.product_name] = {
          delta: 0,
          gamma: 0,
          vega: 0,
          theta: 0,
          monthlyProfile: {}
        };
      }
      
      // Calculate additional option metrics
      const daysToExpiry = calculateDaysToExpiry(pos.maturity_date);
      const timeToExpiry = daysToExpiry / 365;
      const isCall = pos.derivative_type === 'VANILLA_CALL';
      const strike = parseFloat(pos.strike);
      const spot = parseFloat(pos.underlying_price);
      const premium = parseFloat(pos.current_premium);
      
      let impliedVol = null;
      if (strike && spot && premium && timeToExpiry > 0) {
        try {
          impliedVol = calculateImpliedVol(premium, spot, strike, timeToExpiry, isCall);
        } catch (e) {
          console.warn('Failed to calculate IV for position:', pos);
        }
      }
      
      // Aggregate total greeks
      profiles[pos.product_name].delta += pos.Delta_inlots || 0;
      profiles[pos.product_name].gamma += pos.gamma || 0;
      profiles[pos.product_name].vega += pos.vega || 0;
      profiles[pos.product_name].theta += pos.theta || 0;
      
      // Store option-specific data
      if (!profiles[pos.product_name].optionMetrics) {
        profiles[pos.product_name].optionMetrics = [];
      }
      
      if (strike && impliedVol) {
        profiles[pos.product_name].optionMetrics.push({
          strike,
          impliedVol,
          daysToExpiry,
          type: pos.derivative_type,
          lots: pos.active_lots,
          month: pos.contract_month
        });
      }
      
      // Process monthly profiles
      const month = pos.contract_month?.split('.')[0] || 'Unknown';
      if (!profiles[pos.product_name].monthlyProfile[month]) {
        profiles[pos.product_name].monthlyProfile[month] = {
          delta: 0,
          gamma: 0,
          vega: 0,
          theta: 0
        };
      }
      
      profiles[pos.product_name].monthlyProfile[month].delta += pos.Delta_inlots || 0;
      profiles[pos.product_name].monthlyProfile[month].gamma += pos.gamma || 0;
      profiles[pos.product_name].monthlyProfile[month].vega += pos.vega || 0;
      profiles[pos.product_name].monthlyProfile[month].theta += pos.theta || 0;
    });
    
    return profiles;
  };
  
  // Helper function to format numbers with proper negative signs
  const formatNumber = (value, decimals = 0) => {
    if (value === null || value === undefined || isNaN(value)) return '0';
    const num = Number(value);
    if (num === 0) return '0';
    
    const formatted = Math.abs(num).toLocaleString(undefined, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
    
    return num < 0 ? `-${formatted}` : formatted;
  };

  // Helper function to format currency with proper negative signs
  const formatCurrency = (value, currency = '$') => {
    if (value === null || value === undefined || isNaN(value)) return `${currency}0`;
    const num = Number(value);
    if (num === 0) return `${currency}0`;
    
    const formatted = Math.abs(num).toLocaleString();
    return num < 0 ? `-${currency}${formatted}` : `${currency}${formatted}`;
  };

  // Convert month code to numeric value for sorting
  const getMonthValue = (monthCode) => {
    if (!monthCode) return 0;
    const year = parseInt(monthCode.slice(-2));
    const month = monthCode.slice(0, 1);
    const monthMap = {
      'F': 1, 'G': 2, 'H': 3, 'J': 4, 'K': 5, 'M': 6,
      'N': 7, 'Q': 8, 'U': 9, 'V': 10, 'X': 11, 'Z': 12
    };
    return (year * 12) + (monthMap[month] || 0);
  };
  
  // Check if month code is expired (before May 1, 2025)
  const isMonthExpired = (monthCode) => {
    if (!monthCode) return false;
    
    const cutoffDate = new Date('2025-05-01');
    const cutoffYear = cutoffDate.getFullYear() - 2000; // Get last 2 digits (25)
    const cutoffMonth = cutoffDate.getMonth() + 1; // 1-indexed month (5 for May)
    
    const year = parseInt(monthCode.slice(-2));
    const month = monthCode.slice(0, 1);
    const monthMap = {
      'F': 1, 'G': 2, 'H': 3, 'J': 4, 'K': 5, 'M': 6,
      'N': 7, 'Q': 8, 'U': 9, 'V': 10, 'X': 11, 'Z': 12
    };
    const monthValue = monthMap[month] || 0;
    
    if (year < cutoffYear) return true; // Earlier year
    if (year === cutoffYear && monthValue < cutoffMonth) return true; // Same year, earlier month
    
    return false;
  };
  
  // Format month code to readable name
  const formatMonthName = (monthCode) => {
    if (!monthCode) return 'Unknown';
    
    const monthCodes = {
      'F': 'Jan', 'G': 'Feb', 'H': 'Mar', 'J': 'Apr',
      'K': 'May', 'M': 'Jun', 'N': 'Jul', 'Q': 'Aug',
      'U': 'Sep', 'V': 'Oct', 'X': 'Nov', 'Z': 'Dec'
    };
    
    if (monthCode.length > 0) {
      const monthLetter = monthCode.charAt(0);
      const year = monthCode.slice(-2);
      if (monthCodes[monthLetter]) {
        return `${monthCodes[monthLetter]}-${year}`;
      }
    }
    
    return monthCode;
  };
  
  // Get filtered positions by selected product and month
  const getFilteredPositions = () => {
    if (!selectedProduct) return [];
    
    let filtered = positions.filter(pos => pos.product_name === selectedProduct);
    
    if (selectedMonth) {
      filtered = filtered.filter(pos => pos.contract_month === selectedMonth);
    }
    
    return filtered;
  };
  
  // Generate PnL scenarios for specific month or overall
  const generateScenarioAnalysis = (month = null) => {
    if (!selectedProduct || !greekProfile[selectedProduct]) return [];
    
    let profile = { ...greekProfile[selectedProduct] };
    
    // If month is specified, use that month's profile instead of overall
    if (month && profile.monthlyProfile && profile.monthlyProfile[month]) {
      profile = profile.monthlyProfile[month];
    }
    
    const scenarios = [];
    
    // Generate price move scenarios
    for (let move = -20; move <= 20; move += 2) {
      const priceChange = move / 100;
      const deltaEffect = profile.delta * priceChange;
      const gammaEffect = 0.5 * profile.gamma * priceChange * priceChange;
      const thetaEffect = profile.theta / 365;
      const vegaEffect = 0; // Assuming no vol change in price scenario
      
      const pnl = deltaEffect + gammaEffect + thetaEffect;
      
      scenarios.push({
        priceMove: move,
        pnl: pnl.toFixed(2),
        deltaEffect: deltaEffect.toFixed(2),
        gammaEffect: gammaEffect.toFixed(2),
        thetaEffect: thetaEffect.toFixed(2),
        vegaEffect: vegaEffect.toFixed(2)
      });
    }
    
    return scenarios;
  };
  
  // Generate vega P&L scenarios for specific month or overall
  const calculateVegaScenarios = (month = null) => {
    if (!selectedProduct || !greekProfile[selectedProduct]) return [];
    
    let profile = { ...greekProfile[selectedProduct] };
    
    // If month is specified, use that month's profile instead of overall
    if (month && profile.monthlyProfile && profile.monthlyProfile[month]) {
      profile = profile.monthlyProfile[month];
    }
    
    const scenarios = [];
    
    // Generate vol scenarios
    for (let volMove = -30; volMove <= 30; volMove += 5) {
      const volChange = volMove / 100;
      const vegaPnL = profile.vega * volChange;
      
      scenarios.push({
        volMove,
        vegaPnL: vegaPnL.toFixed(2)
      });
    }
    
    return scenarios;
  };
  
  // Calculate weighted average maturity for greeks
  const calculateWeightedMaturity = (greekType) => {
    if (!selectedProduct || !greekProfile[selectedProduct]?.monthlyProfile) return 0;
    
    const monthlyProfile = greekProfile[selectedProduct].monthlyProfile;
    let totalWeight = 0;
    let weightedSum = 0;
    
    Object.entries(monthlyProfile).forEach(([month, data]) => {
      const monthValue = getMonthValue(month);
      const absValue = Math.abs(data[greekType] || 0);
      totalWeight += absValue;
      weightedSum += absValue * monthValue;
    });
    
    return totalWeight !== 0 ? (weightedSum / totalWeight) : 0;
  };
  
  // Get data for monthly breakdown, filtering out months with all zero Greeks and expired months
  const getMonthlyData = () => {
    if (!selectedProduct || !greekProfile[selectedProduct]?.monthlyProfile) return [];
    
    return Object.entries(greekProfile[selectedProduct].monthlyProfile)
      .map(([month, data]) => ({
        month,
        monthName: formatMonthName(month),
        ...data,
        sortValue: getMonthValue(month)
      }))
      // Filter out expired months (before May 1, 2025)
      .filter(monthData => !isMonthExpired(monthData.month))
      // Filter out months where all Greeks are zero (no active positions)
      .filter(monthData => {
        // Check if at least one Greek has a non-zero value
        return Math.abs(monthData.delta) > 0.001 || 
               Math.abs(monthData.gamma) > 0.00001 || 
               Math.abs(monthData.vega) > 0.001 || 
               Math.abs(monthData.theta) > 0.001;
      })
      .sort((a, b) => a.sortValue - b.sortValue);
  };
  
  // Get strike distribution data with month filtering
  const getStrikeDistribution = () => {
    if (!selectedProduct || !greekProfile[selectedProduct]?.optionMetrics) return [];
    
    let metrics = [...greekProfile[selectedProduct].optionMetrics];
    
    // Filter by month if selected
    if (selectedMonth) {
      metrics = metrics.filter(m => m.month === selectedMonth);
    }
    
    // Group by strike
    const strikeMap = {};
    metrics.forEach(m => {
      if (!strikeMap[m.strike]) {
        strikeMap[m.strike] = {
          strike: m.strike,
          call: 0,
          put: 0,
          totalLots: 0
        };
      }
      
      if (m.type === 'VANILLA_CALL') {
        strikeMap[m.strike].call += m.lots || 0;
      } else if (m.type === 'VANILLA_PUT') {
        strikeMap[m.strike].put += m.lots || 0;
      }
      
      strikeMap[m.strike].totalLots += m.lots || 0;
    });
    
    // Convert to array and sort by strike
    return Object.values(strikeMap).sort((a, b) => a.strike - b.strike);
  };
  
  // Get implied volatility curve data with month filtering
  const getVolatilityCurve = () => {
    if (!selectedProduct || !greekProfile[selectedProduct]?.optionMetrics) return [];
    
    let metrics = [...greekProfile[selectedProduct].optionMetrics];
    
    // Filter by month if selected
    if (selectedMonth) {
      metrics = metrics.filter(m => m.month === selectedMonth);
    }
    
    // Map to data points for chart
    return metrics.map(m => ({
      strike: m.strike,
      impliedVol: m.impliedVol * 100,
      daysToExpiry: m.daysToExpiry,
      moneyness: m.strike / (getUnderlyingPrice() || 100),
      type: m.type === 'VANILLA_CALL' ? 'Call' : 'Put'
    })).sort((a, b) => a.strike - b.strike);
  };
  
  // Get underlying price for selected product
  const getUnderlyingPrice = () => {
    if (!selectedProduct) return null;
    
    const productPosition = positions.find(p => p.product_name === selectedProduct);
    return productPosition?.underlying_price || 100;
  };
  
  // Prepare monthly data for charts
  const monthlyData = getMonthlyData();
  
  // Get available expiry months for filtering, excluding expired months
  const expiryMonths = selectedProduct && greekProfile[selectedProduct]?.optionMetrics
    ? [...new Set(greekProfile[selectedProduct].optionMetrics
        .map(m => m.month)
        .filter(month => !isMonthExpired(month)))]
    : [];
  
  // Calculate summary metrics
  const getMetricByMonth = (greekType) => {
    if (!selectedProduct || !greekProfile[selectedProduct]) return 0;
    
    if (selectedMonth && greekProfile[selectedProduct].monthlyProfile && 
        greekProfile[selectedProduct].monthlyProfile[selectedMonth]) {
      return greekProfile[selectedProduct].monthlyProfile[selectedMonth][greekType] || 0;
    }
    
    return greekProfile[selectedProduct][greekType] || 0;
  };
  
  // Render tabs for different sections
  return (
    <div className="p-4 space-y-4">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold">Advanced Options Analysis</h1>
          <p className="text-sm text-gray-500">Only showing active positions (expiring on or after May 1, 2025)</p>
        </div>
        <div className="flex space-x-4">
          {/* Product selector */}
          <select 
            className="px-4 py-2 border rounded-lg"
            value={selectedProduct || ''}
            onChange={(e) => setSelectedProduct(e.target.value)}
          >
            {Object.keys(greekProfile).map(product => (
              <option key={product} value={product}>{product}</option>
            ))}
          </select>
        </div>
      </div>
      
      {/* Market Data Controls - Show for all products */}
      {selectedProduct && (
        <Card className="mb-4">
          <CardHeader>
            <CardTitle>Market Data Controls</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {/* Market data controls for all products */}
              <div className="grid grid-cols-3 gap-6">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Interest Rate (%)
                  </label>
                  <input
                    type="text"
                    value={interestRateDisplay}
                    onChange={(e) => {
                      setInterestRateDisplay(e.target.value);
                    }}
                    onBlur={(e) => {
                      const value = parseFloat(e.target.value);
                      if (!isNaN(value)) {
                        setInterestRate(value / 100);
                        setInterestRateDisplay(value.toFixed(1));
                      } else {
                        setInterestRateDisplay((interestRate * 100).toFixed(1));
                      }
                    }}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
                    style={{ 
                      MozAppearance: 'textfield',
                      WebkitAppearance: 'none',
                      appearance: 'none'
                    }}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    {getCurrentVolatilityInfo().label}
                  </label>
                  <input
                    type="text"
                    value={volatilityDisplay}
                    onChange={(e) => {
                      setVolatilityDisplay(e.target.value);
                    }}
                    onBlur={(e) => {
                      const value = parseFloat(e.target.value);
                      const { vol, setter } = getCurrentVolatilityInfo();
                      if (!isNaN(value)) {
                        setter(value / 100);
                        setVolatilityDisplay(value.toFixed(0));
                      } else {
                        setVolatilityDisplay((vol * 100).toFixed(0));
                      }
                    }}
                    onFocus={() => {
                      // Update display value when switching between products
                      const { vol } = getCurrentVolatilityInfo();
                      setVolatilityDisplay((vol * 100).toFixed(0));
                    }}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
                    style={{ 
                      MozAppearance: 'textfield',
                      WebkitAppearance: 'none',
                      appearance: 'none'
                    }}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Underlying Price Adjustment (%)
                  </label>
                  <input
                    type="text"
                    value={priceAdjustmentDisplay}
                    onChange={(e) => {
                      setPriceAdjustmentDisplay(e.target.value);
                    }}
                    onBlur={(e) => {
                      const value = parseFloat(e.target.value);
                      if (!isNaN(value)) {
                        setUnderlyingPriceAdjustment(value);
                        setPriceAdjustmentDisplay(value.toFixed(1));
                      } else {
                        setPriceAdjustmentDisplay(underlyingPriceAdjustment.toFixed(1));
                      }
                    }}
                    placeholder="e.g., -2.0 for -2%"
                    className="w-full px-3 py-2 border border-gray-300 rounded-md focus:ring-blue-500 focus:border-blue-500"
                    style={{ 
                      MozAppearance: 'textfield',
                      WebkitAppearance: 'none',
                      appearance: 'none'
                    }}
                  />
                </div>
              </div>
              
              {/* Control buttons */}
              <div className="flex justify-end gap-3">
                <button
                  onClick={() => {
                    // Reset to original CSV data
                    console.log('Resetting to CSV data');
                    setPositions(originalPositions);
                    const profiles = processGreekProfiles(originalPositions);
                    setGreekProfile(profiles);
                    console.log('Reset to CSV data completed');
                  }}
                  className="bg-gray-600 text-white px-6 py-2 rounded-md hover:bg-gray-700 focus:ring-2 focus:ring-gray-500 focus:ring-offset-2"
                >
                  Reset to CSV
                </button>
                <button
                  onClick={async () => {
                    // Trigger recalculation with updated parameters
                    console.log('Manual recalculation with parameters:', { 
                      product: selectedProduct,
                      euButterVol, 
                      euSmpVol, 
                      usClass3Vol,
                      usCheeseVol,
                      usButterVol,
                      usNfdmVol,
                      usWheyVol,
                      nzMilkVol,
                      defaultVol,
                      interestRate, 
                      underlyingPriceAdjustment: underlyingPriceAdjustment + '%' 
                    });
                    const updatedPositions = await recalculateAllGreeks(positions, interestRate, underlyingPriceAdjustment);
                    console.log('Manual recalculation completed for all products');
                    const profiles = processGreekProfiles(updatedPositions);
                    setGreekProfile(profiles);
                    setPositions(updatedPositions);
                    console.log('Positions state updated with recalculated values for all products');
                  }}
                  className="bg-blue-600 text-white px-6 py-2 rounded-md hover:bg-blue-700 focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
                >
                  Recalculate Greeks
                </button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
      
      {/* Main summary card */}
      <Card className="mb-4">
        <CardHeader>
          <CardTitle className="flex justify-between">
            <span>
              {selectedProduct}
            </span>
            <span className="text-sm text-gray-500">
              Underlying Price: ${getUnderlyingPrice()?.toFixed(2)}
            </span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-5 gap-4">
            <div className="p-4 bg-blue-50 rounded-lg">
              <div className="text-sm text-gray-600">Delta</div>
              <div className="text-xl font-bold">{formatNumber(getMetricByMonth('delta'), 2)}</div>
            </div>
            <div className="p-4 bg-green-50 rounded-lg">
              <div className="text-sm text-gray-600">Gamma</div>
              <div className="text-xl font-bold">{formatNumber(getMetricByMonth('gamma'), 4)}</div>
            </div>
            <div className="p-4 bg-purple-50 rounded-lg">
              <div className="text-sm text-gray-600">Vega</div>
              <div className="text-xl font-bold">{formatNumber(getMetricByMonth('vega'), 2)}</div>
            </div>
            <div className="p-4 bg-red-50 rounded-lg">
              <div className="text-sm text-gray-600">Theta</div>
              <div className="text-xl font-bold">{formatNumber(getMetricByMonth('theta'), 2)}</div>
            </div>
            <div className="p-4 bg-amber-50 rounded-lg">
              <div className="text-sm text-gray-600">Total MTM</div>
              <div className="text-xl font-bold">
                {formatCurrency(monthlyData.reduce((sum, month) => {
                  const monthMTM = positions
                    .filter(pos => pos.product_name === selectedProduct && pos.contract_month?.split('.')[0] === month.month)
                    .reduce((monthSum, pos) => {
                      // Use already calculated MTM from recalculateEUGreeks function
                      let mtm = parseFloat(pos['mtm-usd']) || 0;
                      
                      return monthSum + mtm;
                    }, 0);
                  return sum + monthMTM;
                }, 0))}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
      
      {/* Main tabs for analysis sections */}
      {selectedProduct && (
        <Tabs defaultValue="overview" className="space-y-4">
          <TabsList className="grid grid-cols-4 w-full">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="delta">Delta</TabsTrigger>
            <TabsTrigger value="gamma">Gamma</TabsTrigger>
            <TabsTrigger value="vega-theta">Vega/Theta</TabsTrigger>
          </TabsList>
          
          {/* OVERVIEW TAB */}
          <TabsContent value="overview">
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                {/* P&L Scenario Analysis Table */}
                <Card>
                  <CardHeader>
                    <CardTitle>P&L Scenario Analysis</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="overflow-x-auto">
                      <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50">
                          <tr>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Price Move</th>
                            <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                              <span className="text-blue-600">Delta P&L</span>
                            </th>
                            <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                              <span className="text-green-600">Gamma P&L</span>
                            </th>
                            <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                              <span className="text-purple-600">Vega P&L</span>
                            </th>
                            <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                              <span className="text-red-600">Total P&L</span>
                            </th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                          {[-20, -15, -10, -5, 0, 5, 10, 15, 20].map((priceMove) => {
                            const currentSpot = spotPrice;
                            const newPrice = currentSpot * (1 + priceMove / 100);
                            const priceChange = newPrice - currentSpot;
                            
                            // Calculate P&L effects for selected product
                            const productProfile = greekProfile[selectedProduct];
                            if (!productProfile) return null;
                            
                            const deltaPnL = productProfile.delta * priceChange;
                            const gammaPnL = 0.5 * productProfile.gamma * priceChange * priceChange;
                            
                            // Calculate vega P&L based on typical vol change with price move
                            // Assume 0.5% vol change per 1% price move (negative correlation)
                            const volChange = -priceMove * 0.005; // Convert to decimal
                            const vegaPnL = productProfile.vega * volChange * 100; // vega is per 1% vol point
                            
                            const totalPnL = deltaPnL + gammaPnL + vegaPnL;
                            
                            return (
                              <tr key={priceMove} className={priceMove === 0 ? 'bg-yellow-50' : ''}>
                                <td className="px-4 py-2 whitespace-nowrap text-sm font-medium text-gray-900">
                                  {priceMove > 0 ? '+' : ''}{priceMove}%
                                </td>
                                <td className={`px-4 py-2 whitespace-nowrap text-sm text-right ${deltaPnL >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                  {formatCurrency(deltaPnL)}
                                </td>
                                <td className={`px-4 py-2 whitespace-nowrap text-sm text-right ${gammaPnL >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                  {formatCurrency(gammaPnL)}
                                </td>
                                <td className={`px-4 py-2 whitespace-nowrap text-sm text-right ${vegaPnL >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                  {formatCurrency(vegaPnL)}
                                </td>
                                <td className={`px-4 py-2 whitespace-nowrap text-sm text-right font-medium ${totalPnL >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                  {formatCurrency(totalPnL)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>
                
                {/* Greek Profile Table - All Greeks By Month */}
                <Card>
                <CardHeader>
                  <CardTitle>Greek Profile By Month</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Month</th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                            <span className="text-blue-600">Delta</span>
                          </th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                            <span className="text-green-600">Gamma</span>
                          </th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                            <span className="text-purple-600">Vega</span>
                          </th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                            <span className="text-red-600">Theta</span>
                          </th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                            <span className="text-orange-600">MTM</span>
                          </th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {monthlyData.map((month, index) => {
                          // Calculate MTM for this month
                          const monthMTM = positions
                            .filter(pos => pos.product_name === selectedProduct && pos.contract_month?.split('.')[0] === month.month)
                            .reduce((sum, pos) => {
                              // Use already calculated MTM from recalculateEUGreeks function
                              let mtm = parseFloat(pos['mtm-usd']) || 0;
                              
                              return sum + mtm;
                            }, 0);
                          
                          return (
                            <tr key={index} className={selectedMonth === month.month ? 'bg-blue-50' : ''}>
                              <td className="px-4 py-2 whitespace-nowrap text-sm font-medium text-gray-900">
                                {month.monthName}
                              </td>
                              <td className={`px-4 py-2 whitespace-nowrap text-sm text-right ${month.delta >= 0 ? 'text-blue-600' : 'text-blue-800'}`}>
                                {formatNumber(month.delta, 2)}
                              </td>
                              <td className={`px-4 py-2 whitespace-nowrap text-sm text-right ${month.gamma >= 0 ? 'text-green-600' : 'text-green-800'}`}>
                                {formatNumber(month.gamma, 4)}
                              </td>
                              <td className={`px-4 py-2 whitespace-nowrap text-sm text-right ${month.vega >= 0 ? 'text-purple-600' : 'text-purple-800'}`}>
                                {formatNumber(month.vega, 2)}
                              </td>
                              <td className={`px-4 py-2 whitespace-nowrap text-sm text-right ${month.theta >= 0 ? 'text-red-600' : 'text-red-800'}`}>
                                {formatNumber(month.theta, 2)}
                              </td>
                              <td className={`px-4 py-2 whitespace-nowrap text-sm text-right ${monthMTM >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                {formatCurrency(monthMTM)}
                              </td>
                            </tr>
                          );
                        })}
                        {/* Totals row */}
                        <tr className="bg-gray-50 font-medium">
                          <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-gray-900">
                            TOTAL
                          </td>
                          <td className={`px-4 py-2 whitespace-nowrap text-sm font-bold text-right ${greekProfile[selectedProduct]?.delta >= 0 ? 'text-blue-600' : 'text-blue-800'}`}>
                            {formatNumber(greekProfile[selectedProduct]?.delta, 2)}
                          </td>
                          <td className={`px-4 py-2 whitespace-nowrap text-sm font-bold text-right ${greekProfile[selectedProduct]?.gamma >= 0 ? 'text-green-600' : 'text-green-800'}`}>
                            {formatNumber(greekProfile[selectedProduct]?.gamma, 4)}
                          </td>
                          <td className={`px-4 py-2 whitespace-nowrap text-sm font-bold text-right ${greekProfile[selectedProduct]?.vega >= 0 ? 'text-purple-600' : 'text-purple-800'}`}>
                            {formatNumber(greekProfile[selectedProduct]?.vega, 2)}
                          </td>
                          <td className={`px-4 py-2 whitespace-nowrap text-sm font-bold text-right ${greekProfile[selectedProduct]?.theta >= 0 ? 'text-red-600' : 'text-red-800'}`}>
                            {formatNumber(greekProfile[selectedProduct]?.theta, 2)}
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-right">
                            {formatCurrency(monthlyData.reduce((sum, month) => {
                              const monthMTM = positions
                                .filter(pos => pos.product_name === selectedProduct && pos.contract_month?.split('.')[0] === month.month)
                                .reduce((monthSum, pos) => {
                                  // Use already calculated MTM from recalculateEUGreeks function
                                  let mtm = parseFloat(pos['mtm-usd']) || 0;
                                  
                                  return monthSum + mtm;
                                }, 0);
                              return sum + monthMTM;
                            }, 0))}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
              </div>
              
              {/* Strike Distribution Table - Full Width */}
              <Card>
                <CardHeader>
                  <CardTitle>Strike Distribution - All Months</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Month</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Strike</th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                            <span className="text-blue-600">Calls (Lots)</span>
                          </th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                            <span className="text-blue-600">Call MTM</span>
                          </th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                            <span className="text-red-600">Puts (Lots)</span>
                          </th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                            <span className="text-red-600">Put MTM</span>
                          </th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Total MTM
                          </th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {/* Totals row at top */}
                        {(() => {
                          // Calculate totals from the same data that generates the sub-totals
                          const strikeMonthMap = {};
                          positions
                            .filter(pos => pos.product_name === selectedProduct && pos.strike !== null)
                            .forEach(pos => {
                              const strike = pos.strike;
                              const month = pos.contract_month || "Unknown";
                              const key = `${strike}-${month}`;
                              
                              if (!strikeMonthMap[key]) {
                                strikeMonthMap[key] = { 
                                  callLots: 0, putLots: 0, callMTM: 0, putMTM: 0, totalMTM: 0, totalLots: 0
                                };
                              }
                              
                              // active_lots already includes the sign (negative for sold positions)
                              const lots = pos.active_lots || 0;
                              
                              // Use already calculated MTM from recalculateEUGreeks function
                              let mtm = parseFloat(pos['mtm-usd']) || 0;
                              
                              if (pos.derivative_type === 'VANILLA_CALL') {
                                strikeMonthMap[key].callLots += lots;
                                strikeMonthMap[key].callMTM += mtm;
                              } else if (pos.derivative_type === 'VANILLA_PUT') {
                                strikeMonthMap[key].putLots += lots;
                                strikeMonthMap[key].putMTM += mtm;
                              }
                              strikeMonthMap[key].totalLots += Math.abs(lots);
                              strikeMonthMap[key].totalMTM += mtm;
                            });
                          
                          // Process futures for total calculation
                          const futuresMonthMap = {};
                          positions
                            .filter(pos => pos.product_name === selectedProduct && 
                                          pos.derivative_type === 'FUTURE' && 
                                          pos.strike === null)
                            .forEach(pos => {
                              const month = pos.contract_month || "Unknown";
                              
                              if (!futuresMonthMap[month]) {
                                futuresMonthMap[month] = {
                                  month,
                                  monthName: formatMonthName(month),
                                  lots: 0,
                                  mtm: 0
                                };
                              }
                              
                              // active_lots already includes the sign (negative for sold positions)
                              const lots = pos.active_lots || 0;
                              const mtm = parseFloat(pos['mtm-usd']) || 0;
                              
                              futuresMonthMap[month].lots += lots;
                              futuresMonthMap[month].mtm += mtm;
                            });
                          
                          // Only include entries that have non-zero lots (matching the filtering in sub-totals)
                          const activeTotals = Object.values(strikeMonthMap)
                            .filter(data => data.totalLots > 0)
                            .reduce((totals, data) => ({
                              callLots: totals.callLots + data.callLots,
                              putLots: totals.putLots + data.putLots,
                              callMTM: totals.callMTM + data.callMTM,
                              putMTM: totals.putMTM + data.putMTM,
                              totalMTM: totals.totalMTM + data.totalMTM
                            }), { callLots: 0, putLots: 0, callMTM: 0, putMTM: 0, totalMTM: 0 });
                          
                          // Add futures MTM to the total
                          const futuresMTM = Object.values(futuresMonthMap)
                            .filter(futures => Math.abs(futures.lots) > 0)
                            .reduce((total, futures) => total + futures.mtm, 0);
                          
                          activeTotals.totalMTM += futuresMTM;
                          
                          return (
                            <tr className="bg-gray-50 font-medium">
                              <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-gray-900">
                                TOTAL
                              </td>
                              <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-gray-900">
                                All Months
                              </td>
                              <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-right text-blue-600">
                                {formatNumber(activeTotals.callLots)}
                              </td>
                              <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-right">
                                {formatCurrency(activeTotals.callMTM)}
                              </td>
                              <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-right text-red-600">
                                {formatNumber(activeTotals.putLots)}
                              </td>
                              <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-right">
                                {formatCurrency(activeTotals.putMTM)}
                              </td>
                              <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-right">
                                {formatCurrency(activeTotals.totalMTM)}
                              </td>
                            </tr>
                          );
                        })()}
                        
                        {/* Get all positions by strike and month, filtering out null strikes (futures) */}
                        {(() => {
                          // Create a map of strike+month -> {calls, puts, total, month, monthName}
                          const strikeMonthMap = {};
                          positions
                            .filter(pos => pos.product_name === selectedProduct && pos.strike !== null)
                            .forEach(pos => {
                              const strike = pos.strike;
                              const month = pos.contract_month || "Unknown";
                              const key = `${strike}-${month}`;
                              
                              if (!strikeMonthMap[key]) {
                                strikeMonthMap[key] = { 
                                  strike,
                                  month,
                                  monthName: formatMonthName(month),
                                  calls: 0, 
                                  puts: 0, 
                                  total: 0,
                                  callMTM: 0,
                                  putMTM: 0,
                                  totalMTM: 0
                                };
                              }
                              
                              // Handle position sign (negative for sold, positive for bought)
                              // active_lots already includes the sign (negative for sold positions)
                              const lots = pos.active_lots || 0;
                              
                              // Use already calculated MTM from recalculateEUGreeks function
                              let mtm = parseFloat(pos['mtm-usd']) || 0;
                              
                              if (pos.derivative_type === 'VANILLA_CALL') {
                                strikeMonthMap[key].calls += lots;
                                strikeMonthMap[key].callMTM += mtm;
                              } else if (pos.derivative_type === 'VANILLA_PUT') {
                                strikeMonthMap[key].puts += lots;
                                strikeMonthMap[key].putMTM += mtm;
                              }
                              
                              // Use absolute value for total lots count, but keep track of direction
                              strikeMonthMap[key].total += Math.abs(lots);
                              strikeMonthMap[key].totalMTM += mtm;
                            });
                          
                          // Process futures positions separately
                          const futuresMonthMap = {};
                          positions
                            .filter(pos => pos.product_name === selectedProduct && 
                                          pos.derivative_type === 'FUTURE' && 
                                          pos.strike === null)
                            .forEach(pos => {
                              const month = pos.contract_month || "Unknown";
                              
                              if (!futuresMonthMap[month]) {
                                futuresMonthMap[month] = {
                                  month,
                                  monthName: formatMonthName(month),
                                  lots: 0,
                                  mtm: 0
                                };
                              }
                              
                              // active_lots already includes the sign (negative for sold positions)
                              const lots = pos.active_lots || 0;
                              const mtm = parseFloat(pos['mtm-usd']) || 0;
                              
                              futuresMonthMap[month].lots += lots;
                              futuresMonthMap[month].mtm += mtm;
                            });
                          
                          // Group by month, then by strike
                          const monthGroups = {};
                          Object.values(strikeMonthMap)
                            .filter(data => data.total > 0) // Filter out expired positions with zero lots
                            .forEach(data => {
                              if (!monthGroups[data.month]) {
                                monthGroups[data.month] = {
                                  month: data.month,
                                  monthName: data.monthName,
                                  sortValue: getMonthValue(data.month),
                                  strikes: [],
                                  totalCalls: 0,
                                  totalPuts: 0,
                                  totalLots: 0,
                                  totalCallMTM: 0,
                                  totalPutMTM: 0,
                                  totalMTM: 0,
                                  futuresMTM: 0,
                                  futuresLots: 0
                                };
                              }
                              monthGroups[data.month].strikes.push(data);
                              monthGroups[data.month].totalCalls += data.calls;
                              monthGroups[data.month].totalPuts += data.puts;
                              monthGroups[data.month].totalLots += data.total;
                              monthGroups[data.month].totalCallMTM += data.callMTM;
                              monthGroups[data.month].totalPutMTM += data.putMTM;
                              monthGroups[data.month].totalMTM += data.totalMTM;
                            });
                          
                          // Add futures data to existing month groups or create new ones
                          Object.values(futuresMonthMap)
                            .filter(futures => Math.abs(futures.lots) > 0)
                            .forEach(futures => {
                              if (!monthGroups[futures.month]) {
                                monthGroups[futures.month] = {
                                  month: futures.month,
                                  monthName: futures.monthName,
                                  sortValue: getMonthValue(futures.month),
                                  strikes: [],
                                  totalCalls: 0,
                                  totalPuts: 0,
                                  totalLots: 0,
                                  totalCallMTM: 0,
                                  totalPutMTM: 0,
                                  totalMTM: 0,
                                  futuresMTM: 0,
                                  futuresLots: 0
                                };
                              }
                              monthGroups[futures.month].futuresMTM = futures.mtm;
                              monthGroups[futures.month].futuresLots = futures.lots;
                              monthGroups[futures.month].totalMTM += futures.mtm;
                            });
                          
                          // Sort months and strikes
                          const sortedMonths = Object.values(monthGroups)
                            .sort((a, b) => a.sortValue - b.sortValue);
                            
                          // Create month headers and rows
                          return sortedMonths.flatMap((monthGroup, mIndex) => {
                            // Sort strikes within each month
                            const sortedStrikes = monthGroup.strikes.sort((a, b) => parseFloat(a.strike) - parseFloat(b.strike));
                            
                            // Create header row with month name and totals
                            const rows = [
                              <tr key={`month-${mIndex}`} className="bg-gray-100 border-t border-gray-300">
                                <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-gray-900">
                                  {monthGroup.monthName}
                                </td>
                                <td className="px-4 py-2 whitespace-nowrap text-sm font-medium text-gray-900">
                                  Totals
                                </td>
                                <td className={`px-4 py-2 whitespace-nowrap text-sm text-right font-medium ${monthGroup.totalCalls >= 0 ? 'text-blue-600' : 'text-blue-800'}`}>
                                  {formatNumber(monthGroup.totalCalls, 2)}
                                </td>
                                <td className={`px-4 py-2 whitespace-nowrap text-sm text-right font-medium ${monthGroup.totalCallMTM >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                  {formatCurrency(monthGroup.totalCallMTM)}
                                </td>
                                <td className={`px-4 py-2 whitespace-nowrap text-sm text-right font-medium ${monthGroup.totalPuts >= 0 ? 'text-red-600' : 'text-red-800'}`}>
                                  {formatNumber(monthGroup.totalPuts, 2)}
                                </td>
                                <td className={`px-4 py-2 whitespace-nowrap text-sm text-right font-medium ${monthGroup.totalPutMTM >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                  {formatCurrency(monthGroup.totalPutMTM)}
                                </td>
                                <td className={`px-4 py-2 whitespace-nowrap text-sm text-right font-medium ${monthGroup.totalMTM >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                  {formatCurrency(monthGroup.totalMTM)}
                                </td>
                              </tr>
                            ];
                            
                            // Create rows for each strike
                            const strikeRows = sortedStrikes.map((data, sIndex) => (
                              <tr key={`month-${mIndex}-strike-${sIndex}`} className="border-b border-gray-100">
                                <td className="px-4 py-2 whitespace-nowrap text-sm font-medium text-gray-900">
                                </td>
                                <td className="px-4 py-2 whitespace-nowrap text-sm font-medium text-gray-900">
                                  {data.strike}
                                </td>
                                <td className={`px-4 py-2 whitespace-nowrap text-sm text-right ${data.calls >= 0 ? 'text-blue-600' : 'text-blue-800'}`}>
                                  {formatNumber(data.calls, 2)}
                                </td>
                                <td className={`px-4 py-2 whitespace-nowrap text-sm text-right ${data.callMTM >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                  {formatCurrency(data.callMTM)}
                                </td>
                                <td className={`px-4 py-2 whitespace-nowrap text-sm text-right ${data.puts >= 0 ? 'text-red-600' : 'text-red-800'}`}>
                                  {formatNumber(data.puts, 2)}
                                </td>
                                <td className={`px-4 py-2 whitespace-nowrap text-sm text-right ${data.putMTM >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                  {formatCurrency(data.putMTM)}
                                </td>
                                <td className={`px-4 py-2 whitespace-nowrap text-sm text-right ${data.totalMTM >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                  {formatCurrency(data.totalMTM)}
                                </td>
                              </tr>
                            ));
                            
                            // Add futures row if there are futures for this month
                            const futuresRows = [];
                            if (Math.abs(monthGroup.futuresLots) > 0) {
                              futuresRows.push(
                                <tr key={`month-${mIndex}-futures`} className="border-b border-gray-100 bg-yellow-50">
                                  <td className="px-4 py-2 whitespace-nowrap text-sm font-medium text-gray-900">
                                  </td>
                                  <td className="px-4 py-2 whitespace-nowrap text-sm font-medium text-gray-900 italic">
                                    Futures
                                  </td>
                                  <td className="px-4 py-2 whitespace-nowrap text-sm text-right text-gray-400">
                                    -
                                  </td>
                                  <td className="px-4 py-2 whitespace-nowrap text-sm text-right text-gray-400">
                                    -
                                  </td>
                                  <td className="px-4 py-2 whitespace-nowrap text-sm text-right text-gray-400">
                                    -
                                  </td>
                                  <td className="px-4 py-2 whitespace-nowrap text-sm text-right text-gray-400">
                                    -
                                  </td>
                                  <td className={`px-4 py-2 whitespace-nowrap text-sm text-right font-medium ${monthGroup.futuresMTM >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                    {formatCurrency(monthGroup.futuresMTM)}
                                  </td>
                                </tr>
                              );
                            }
                            
                            return [...rows, ...strikeRows, ...futuresRows];
                          });
                        })()}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
          
          {/* DELTA TAB */}
          <TabsContent value="delta">
            <div className="grid grid-cols-2 gap-4">
              {/* Delta by Strike Table */}
              <Card>
                <CardHeader>
                  <CardTitle>Delta by Strike - All Months</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Month</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Strike</th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                            <span className="text-blue-600">Call Delta</span>
                          </th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                            <span className="text-red-600">Put Delta</span>
                          </th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Net Delta
                          </th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {/* Totals row at top */}
                        <tr className="bg-gray-50 font-medium">
                          <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-gray-900">
                            TOTAL
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-gray-900">
                            All Months
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-right text-blue-600">
                            {positions
                              .filter(pos => pos.product_name === selectedProduct && pos.derivative_type === 'VANILLA_CALL')
                              .reduce((sum, pos) => sum + (pos.Delta_inlots || 0), 0).toFixed(2)}
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-right text-red-600">
                            {positions
                              .filter(pos => pos.product_name === selectedProduct && pos.derivative_type === 'VANILLA_PUT')
                              .reduce((sum, pos) => sum + (pos.Delta_inlots || 0), 0).toFixed(2)}
                          </td>
                          <td className={`px-4 py-2 whitespace-nowrap text-sm font-bold text-right ${greekProfile[selectedProduct]?.delta >= 0 ? 'text-blue-600' : 'text-red-600'}`}>
                            {greekProfile[selectedProduct]?.delta.toFixed(2)}
                          </td>
                        </tr>
                        
                        {/* Map all positions by strike and month */}
                        {(() => {
                          // Create a map of strike+month -> {callDelta, putDelta, netDelta, month, monthName, strike}
                          const strikeMonthMap = {};
                          positions
                            .filter(pos => pos.product_name === selectedProduct)
                            .forEach(pos => {
                              const strike = pos.strike;
                              const month = pos.contract_month || "Unknown";
                              const key = `${strike}-${month}`;
                              
                              if (!strikeMonthMap[key]) {
                                strikeMonthMap[key] = { 
                                  strike,
                                  month,
                                  monthName: formatMonthName(month),
                                  callDelta: 0, 
                                  putDelta: 0, 
                                  netDelta: 0 
                                };
                              }
                              
                              // Delta should already account for position direction, but double-check
                              const delta = pos.Delta_inlots || 0;
                              // Ensure delta reflects position sign if not already accounted for
                              // If the Delta already accounts for position sign, remove this line
                              //const positionSign = pos.position_sign === 'S' ? -1 : 1;
                              //const signedDelta = delta * positionSign;
                              
                              if (pos.derivative_type === 'VANILLA_CALL') {
                                strikeMonthMap[key].callDelta += delta;
                              } else if (pos.derivative_type === 'VANILLA_PUT') {
                                strikeMonthMap[key].putDelta += delta;
                              }
                              
                              strikeMonthMap[key].netDelta += delta;
                            });
                            
                          // Group by month, then by strike
                          const monthGroups = {};
                          Object.values(strikeMonthMap)
                            .forEach(data => {
                              if (!monthGroups[data.month]) {
                                monthGroups[data.month] = {
                                  month: data.month,
                                  monthName: data.monthName,
                                  sortValue: getMonthValue(data.month),
                                  strikes: [],
                                  totalCallDelta: 0,
                                  totalPutDelta: 0,
                                  totalNetDelta: 0
                                };
                              }
                              monthGroups[data.month].strikes.push(data);
                              monthGroups[data.month].totalCallDelta += data.callDelta;
                              monthGroups[data.month].totalPutDelta += data.putDelta;
                              monthGroups[data.month].totalNetDelta += data.netDelta;
                            });
                          
                          // Sort months and strikes
                          const sortedMonths = Object.values(monthGroups)
                            .sort((a, b) => a.sortValue - b.sortValue);
                            
                          // Create month headers and rows
                          return sortedMonths.flatMap((monthGroup, mIndex) => {
                            // Sort strikes within each month
                            const sortedStrikes = monthGroup.strikes.sort((a, b) => {
                              // Handle null strikes (futures) - they should appear first
                              if (a.strike === null) return -1;
                              if (b.strike === null) return 1;
                              return parseFloat(a.strike) - parseFloat(b.strike);
                            });
                            
                            // Create header row with month name and totals
                            const rows = [
                              <tr key={`month-${mIndex}`} className="bg-gray-100 border-t border-gray-300">
                                <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-gray-900">
                                  {monthGroup.monthName}
                                </td>
                                <td className="px-4 py-2 whitespace-nowrap text-sm font-medium text-gray-900">
                                  Totals
                                </td>
                                <td className={`px-4 py-2 whitespace-nowrap text-sm text-right font-medium ${monthGroup.totalCallDelta >= 0 ? 'text-blue-600' : 'text-blue-800'}`}>
                                  {monthGroup.totalCallDelta.toFixed(2)}
                                </td>
                                <td className={`px-4 py-2 whitespace-nowrap text-sm text-right font-medium ${monthGroup.totalPutDelta >= 0 ? 'text-red-600' : 'text-red-800'}`}>
                                  {monthGroup.totalPutDelta.toFixed(2)}
                                </td>
                                <td className={`px-4 py-2 whitespace-nowrap text-sm text-right font-medium ${monthGroup.totalNetDelta >= 0 ? 'text-blue-600' : 'text-red-600'}`}>
                                  {monthGroup.totalNetDelta.toFixed(2)}
                                </td>
                              </tr>
                            ];
                            
                            // Create rows for each strike
                            const strikeRows = sortedStrikes.map((data, sIndex) => (
                              <tr key={`month-${mIndex}-strike-${sIndex}`} className="border-b border-gray-100">
                                <td className="px-4 py-2 whitespace-nowrap text-sm font-medium text-gray-900">
                                </td>
                                <td className="px-4 py-2 whitespace-nowrap text-sm font-medium text-gray-900">
                                  {data.strike === null ? 'Futures' : data.strike}
                                </td>
                                <td className={`px-4 py-2 whitespace-nowrap text-sm text-right ${data.callDelta >= 0 ? 'text-blue-600' : 'text-blue-800'}`}>
                                  {data.callDelta.toFixed(2)}
                                </td>
                                <td className={`px-4 py-2 whitespace-nowrap text-sm text-right ${data.putDelta >= 0 ? 'text-red-600' : 'text-red-800'}`}>
                                  {data.putDelta.toFixed(2)}
                                </td>
                                <td className={`px-4 py-2 whitespace-nowrap text-sm text-right font-medium ${data.netDelta >= 0 ? 'text-blue-600' : 'text-red-600'}`}>
                                  {data.netDelta.toFixed(2)}
                                </td>
                              </tr>
                            ));
                            
                            return [...rows, ...strikeRows];
                          });
                        })()}
                        
                        {/* Totals row */}
                        <tr className="bg-gray-50 font-medium">
                          <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-gray-900">
                            TOTAL
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-gray-900">
                            All Months
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-right text-blue-600">
                            {positions
                              .filter(pos => pos.product_name === selectedProduct && pos.derivative_type === 'VANILLA_CALL')
                              .reduce((sum, pos) => sum + (pos.Delta_inlots || 0), 0).toFixed(2)}
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-right text-red-600">
                            {positions
                              .filter(pos => pos.product_name === selectedProduct && pos.derivative_type === 'VANILLA_PUT')
                              .reduce((sum, pos) => sum + (pos.Delta_inlots || 0), 0).toFixed(2)}
                          </td>
                          <td className={`px-4 py-2 whitespace-nowrap text-sm font-bold text-right ${greekProfile[selectedProduct]?.delta >= 0 ? 'text-blue-600' : 'text-red-600'}`}>
                            {greekProfile[selectedProduct]?.delta.toFixed(2)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
              
              {/* Delta Scenario Table */}
              <Card>
                <CardHeader>
                  <CardTitle>Delta Scenario Analysis</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Month</th>
                          {[-10, -5, 0, 5, 10].map((priceMove, index) => (
                            <th key={index} className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                              {priceMove > 0 ? '+' : ''}{priceMove}% Move
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {/* Show each month as a row */}
                        {monthlyData.map((month, mIndex) => {
                          const monthScenarios = generateScenarioAnalysis(month.month);
                          
                          return (
                            <tr key={mIndex}>
                              <td className="px-4 py-2 whitespace-nowrap text-sm font-medium text-gray-900">
                                {month.monthName}
                              </td>
                              
                              {/* Delta impact for each price move scenario */}
                              {[-10, -5, 0, 5, 10].map((priceMove, pIndex) => {
                                const deltaPnL = monthScenarios.find(s => s.priceMove === priceMove)?.deltaEffect || 0;
                                
                                return (
                                  <td key={pIndex} className={`px-4 py-2 whitespace-nowrap text-sm text-right ${parseFloat(deltaPnL) >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                    ${parseFloat(deltaPnL).toFixed(2)}
                                  </td>
                                );
                              })}
                            </tr>
                          );
                        })}
                        
                        {/* Totals row */}
                        <tr className="bg-gray-50 font-medium">
                          <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-gray-900">
                            TOTAL
                          </td>
                          
                          {/* Total delta impact for each price move */}
                          {[-10, -5, 0, 5, 10].map((priceMove, index) => {
                            const totalScenarios = generateScenarioAnalysis();
                            const totalDeltaEffect = totalScenarios.find(s => s.priceMove === priceMove)?.deltaEffect || 0;
                            
                            return (
                              <td key={index} className={`px-4 py-2 whitespace-nowrap text-sm font-bold text-right ${parseFloat(totalDeltaEffect) >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                ${parseFloat(totalDeltaEffect).toFixed(2)}
                              </td>
                            );
                          })}
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
          
          {/* GAMMA TAB */}
          <TabsContent value="gamma">
            <div className="grid grid-cols-2 gap-4">
              {/* Gamma by Strike Table */}
              <Card>
                <CardHeader>
                  <CardTitle>Gamma by Strike - All Months</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Month</th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Strike</th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                            <span className="text-blue-600">Call Gamma</span>
                          </th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                            <span className="text-red-600">Put Gamma</span>
                          </th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Net Gamma
                          </th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {/* Totals row at top */}
                        <tr className="bg-gray-50 font-medium">
                          <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-gray-900">
                            TOTAL
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-gray-900">
                            All Months
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-right text-blue-600">
                            {positions
                              .filter(pos => pos.product_name === selectedProduct && pos.derivative_type === 'VANILLA_CALL' && pos.strike !== null)
                              .reduce((sum, pos) => sum + (pos.gamma || 0), 0).toFixed(4)}
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-right text-red-600">
                            {positions
                              .filter(pos => pos.product_name === selectedProduct && pos.derivative_type === 'VANILLA_PUT' && pos.strike !== null)
                              .reduce((sum, pos) => sum + (pos.gamma || 0), 0).toFixed(4)}
                          </td>
                          <td className={`px-4 py-2 whitespace-nowrap text-sm font-bold text-right ${greekProfile[selectedProduct]?.gamma >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                            {greekProfile[selectedProduct]?.gamma.toFixed(4)}
                          </td>
                        </tr>
                        
                        {/* Map all positions by strike and month */}
                        {(() => {
                          // Create a map of strike+month -> {callGamma, putGamma, netGamma, month, monthName, strike}
                          const strikeMonthMap = {};
                          positions
                            .filter(pos => pos.product_name === selectedProduct && pos.strike !== null)
                            .forEach(pos => {
                              const strike = pos.strike;
                              const month = pos.contract_month || "Unknown";
                              const key = `${strike}-${month}`;
                              
                              if (!strikeMonthMap[key]) {
                                strikeMonthMap[key] = { 
                                  strike,
                                  month,
                                  monthName: formatMonthName(month),
                                  callGamma: 0, 
                                  putGamma: 0, 
                                  netGamma: 0 
                                };
                              }
                              
                              // Gamma should already account for position direction, but let's add a comment for clarity
                              const gamma = pos.gamma || 0;
                              // Greek values in the imported data should already account for position sign
                              // If they don't, uncomment the following:
                              // const positionSign = pos.position_sign === 'S' ? -1 : 1;
                              // const signedGamma = gamma * positionSign;
                              
                              if (pos.derivative_type === 'VANILLA_CALL') {
                                strikeMonthMap[key].callGamma += gamma;
                              } else if (pos.derivative_type === 'VANILLA_PUT') {
                                strikeMonthMap[key].putGamma += gamma;
                              }
                              
                              strikeMonthMap[key].netGamma += gamma;
                            });
                            
                          // Group by month, then by strike
                          const monthGroups = {};
                          Object.values(strikeMonthMap)
                            .filter(data => Math.abs(data.netGamma) > 0.000001) // Filter out positions with zero gamma
                            .forEach(data => {
                              if (!monthGroups[data.month]) {
                                monthGroups[data.month] = {
                                  month: data.month,
                                  monthName: data.monthName,
                                  sortValue: getMonthValue(data.month),
                                  strikes: [],
                                  totalCallGamma: 0,
                                  totalPutGamma: 0,
                                  totalNetGamma: 0
                                };
                              }
                              monthGroups[data.month].strikes.push(data);
                              monthGroups[data.month].totalCallGamma += data.callGamma;
                              monthGroups[data.month].totalPutGamma += data.putGamma;
                              monthGroups[data.month].totalNetGamma += data.netGamma;
                            });
                          
                          // Sort months and strikes
                          const sortedMonths = Object.values(monthGroups)
                            .sort((a, b) => a.sortValue - b.sortValue);
                            
                          // Create month headers and rows
                          return sortedMonths.flatMap((monthGroup, mIndex) => {
                            // Sort strikes within each month
                            const sortedStrikes = monthGroup.strikes.sort((a, b) => parseFloat(a.strike) - parseFloat(b.strike));
                            
                            // Create header row with month name and totals
                            const rows = [
                              <tr key={`month-${mIndex}`} className="bg-gray-100 border-t border-gray-300">
                                <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-gray-900">
                                  {monthGroup.monthName}
                                </td>
                                <td className="px-4 py-2 whitespace-nowrap text-sm font-medium text-gray-900">
                                  Totals
                                </td>
                                <td className={`px-4 py-2 whitespace-nowrap text-sm text-right font-medium ${monthGroup.totalCallGamma >= 0 ? 'text-blue-600' : 'text-blue-800'}`}>
                                  {monthGroup.totalCallGamma.toFixed(2)}
                                </td>
                                <td className={`px-4 py-2 whitespace-nowrap text-sm text-right font-medium ${monthGroup.totalPutGamma >= 0 ? 'text-red-600' : 'text-red-800'}`}>
                                  {monthGroup.totalPutGamma.toFixed(2)}
                                </td>
                                <td className={`px-4 py-2 whitespace-nowrap text-sm text-right font-medium ${monthGroup.totalNetGamma >= 0 ? 'text-green-600' : 'text-green-800'}`}>
                                  {monthGroup.totalNetGamma.toFixed(2)}
                                </td>
                              </tr>
                            ];
                            
                            // Create rows for each strike
                            const strikeRows = sortedStrikes.map((data, sIndex) => (
                              <tr key={`month-${mIndex}-strike-${sIndex}`} className="border-b border-gray-100">
                                <td className="px-4 py-2 whitespace-nowrap text-sm font-medium text-gray-900">
                                </td>
                                <td className="px-4 py-2 whitespace-nowrap text-sm font-medium text-gray-900">
                                  {data.strike}
                                </td>
                                <td className={`px-4 py-2 whitespace-nowrap text-sm text-right ${data.callGamma >= 0 ? 'text-blue-600' : 'text-blue-800'}`}>
                                  {data.callGamma.toFixed(2)}
                                </td>
                                <td className={`px-4 py-2 whitespace-nowrap text-sm text-right ${data.putGamma >= 0 ? 'text-red-600' : 'text-red-800'}`}>
                                  {data.putGamma.toFixed(2)}
                                </td>
                                <td className={`px-4 py-2 whitespace-nowrap text-sm text-right font-medium ${data.netGamma >= 0 ? 'text-green-600' : 'text-green-800'}`}>
                                  {data.netGamma.toFixed(2)}
                                </td>
                              </tr>
                            ));
                            
                            return [...rows, ...strikeRows];
                          });
                        })()}
                        
                        {/* Totals row */}
                        <tr className="bg-gray-50 font-medium">
                          <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-gray-900">
                            TOTAL
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-gray-900">
                            All Months
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-right text-blue-600">
                            {positions
                              .filter(pos => pos.product_name === selectedProduct && pos.derivative_type === 'VANILLA_CALL' && pos.strike !== null)
                              .reduce((sum, pos) => sum + (pos.gamma || 0), 0).toFixed(2)}
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-right text-red-600">
                            {positions
                              .filter(pos => pos.product_name === selectedProduct && pos.derivative_type === 'VANILLA_PUT' && pos.strike !== null)
                              .reduce((sum, pos) => sum + (pos.gamma || 0), 0).toFixed(2)}
                          </td>
                          <td className={`px-4 py-2 whitespace-nowrap text-sm font-bold text-right ${
                            positions
                              .filter(pos => pos.product_name === selectedProduct && pos.strike !== null)
                              .reduce((sum, pos) => sum + (pos.gamma || 0), 0) >= 0 ? 'text-green-600' : 'text-green-800'
                          }`}>
                            {positions
                              .filter(pos => pos.product_name === selectedProduct && pos.strike !== null)
                              .reduce((sum, pos) => sum + (pos.gamma || 0), 0).toFixed(2)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
              
              {/* Gamma Month Analysis */}
              <Card>
                <CardHeader>
                  <CardTitle>Gamma and Convexity Analysis</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 gap-4">
                    <div className="p-4 bg-green-50 rounded-lg">
                      <p className="text-sm text-gray-600 mb-2">About Gamma</p>
                      <p className="text-sm">
                        Gamma measures the rate of change in delta with respect to the underlying price.
                        Positive gamma benefits from large price moves in either direction, while negative
                        gamma profits from stable prices.
                      </p>
                    </div>
                    
                    <div className="overflow-x-auto mt-4">
                      <table className="min-w-full divide-y divide-gray-200">
                        <thead className="bg-gray-50">
                          <tr>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Month</th>
                            <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Gamma</th>
                            <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Gamma/Delta Ratio</th>
                            <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">2% Move Impact ($)</th>
                          </tr>
                        </thead>
                        <tbody className="bg-white divide-y divide-gray-200">
                          {monthlyData.map((month, index) => {
                            // Calculate gamma impact for a 2% move
                            // Proper calculation: 0.5 * gamma * (price move in decimal)^2 * underlying price
                            const underlyingPrice = getUnderlyingPrice() || 100;
                            const priceMove = 0.02; // 2% move as decimal
                            const gammaImpact = 0.5 * month.gamma * (priceMove * underlyingPrice) * (priceMove * underlyingPrice);
                            
                            // Calculate gamma/delta ratio (absolute values) - indicator of convexity                            
                            const gammaDeltaRatio = Math.abs(month.delta) > 0.01 ? 
                              Math.abs(month.gamma / month.delta) : 0;
                            
                            return (
                              <tr key={index} className={selectedMonth === month.month ? 'bg-green-50' : ''}>
                                <td className="px-4 py-2 whitespace-nowrap text-sm font-medium text-gray-900">
                                  {month.monthName}
                                </td>
                                <td className={`px-4 py-2 whitespace-nowrap text-sm text-right ${month.gamma >= 0 ? 'text-green-600' : 'text-green-800'}`}>
                                  {month.gamma.toFixed(2)}
                                </td>
                                <td className="px-4 py-2 whitespace-nowrap text-sm text-right">
                                  {gammaDeltaRatio.toFixed(2)}
                                </td>
                                <td className={`px-4 py-2 whitespace-nowrap text-sm text-right ${gammaImpact >= 0 ? 'text-green-600' : 'text-green-800'}`}>
                                  ${gammaImpact.toFixed(2)}
                                </td>
                              </tr>
                            );
                          })}
                          {/* Totals row */}
                          <tr className="bg-gray-50 font-medium">
                            <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-gray-900">
                              TOTAL
                            </td>
                            <td className={`px-4 py-2 whitespace-nowrap text-sm font-bold text-right ${greekProfile[selectedProduct]?.gamma >= 0 ? 'text-green-600' : 'text-green-800'}`}>
                              {greekProfile[selectedProduct]?.gamma.toFixed(2)}
                            </td>
                            <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-right">
                              {Math.abs(greekProfile[selectedProduct]?.delta) > 0.01 ? 
                                Math.abs(greekProfile[selectedProduct]?.gamma / greekProfile[selectedProduct]?.delta).toFixed(2) : '0.00'}
                            </td>
                            <td className={`px-4 py-2 whitespace-nowrap text-sm font-bold text-right ${0.5 * greekProfile[selectedProduct]?.gamma * (0.02 * (getUnderlyingPrice() || 100)) * (0.02 * (getUnderlyingPrice() || 100)) >= 0 ? 'text-green-600' : 'text-green-800'}`}>
                              ${(0.5 * greekProfile[selectedProduct]?.gamma * (0.02 * (getUnderlyingPrice() || 100)) * (0.02 * (getUnderlyingPrice() || 100))).toFixed(2)}
                            </td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
          
          {/* VEGA/THETA TAB */}
          <TabsContent value="vega-theta">
            <div className="grid grid-cols-2 gap-4">
              {/* Vega Analysis Table */}
              <Card>
                <CardHeader>
                  <CardTitle>Vega By Expiry Month</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Month</th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Vega</th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">% of Total</th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">1% Vol Move ($)</th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {monthlyData.map((month, index) => {
                          // Calculate vol impact for different scenarios
                          // For Vega: Impact = Vega * (Vol Change in vol points, not percent)
                          // If vol is 20% and moves to 21%, that's +1 vol point (not 0.01)
                          const onePercentMove = month.vega * 1; // 1 percentage point
                          const fivePercentMove = month.vega * 5; // 5 percentage points
                          // Calculate percentage of total vega
                          const percentOfTotal = greekProfile[selectedProduct]?.vega !== 0 ? 
                            (month.vega / greekProfile[selectedProduct]?.vega) * 100 : 0;
                            
                          return (
                            <tr key={index} className={selectedMonth === month.month ? 'bg-purple-50' : ''}>
                              <td className="px-4 py-2 whitespace-nowrap text-sm font-medium text-gray-900">
                                {month.monthName}
                              </td>
                              <td className={`px-4 py-2 whitespace-nowrap text-sm text-right ${month.vega >= 0 ? 'text-purple-600' : 'text-purple-800'}`}>
                                {formatNumber(month.vega, 2)}
                              </td>
                              <td className="px-4 py-2 whitespace-nowrap text-sm text-right">
                                {percentOfTotal.toFixed(1)}%
                              </td>
                              <td className={`px-4 py-2 whitespace-nowrap text-sm text-right ${onePercentMove >= 0 ? 'text-purple-600' : 'text-purple-800'}`}>
                                {formatCurrency(onePercentMove)}
                              </td>
                            </tr>
                          );
                        })}
                        {/* Totals row */}
                        <tr className="bg-gray-50 font-medium">
                          <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-gray-900">
                            TOTAL
                          </td>
                          <td className={`px-4 py-2 whitespace-nowrap text-sm font-bold text-right ${greekProfile[selectedProduct]?.vega >= 0 ? 'text-purple-600' : 'text-purple-800'}`}>
                            {formatNumber(greekProfile[selectedProduct]?.vega, 2)}
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-right">
                            100.0%
                          </td>
                          <td className={`px-4 py-2 whitespace-nowrap text-sm font-bold text-right ${greekProfile[selectedProduct]?.vega * 1 >= 0 ? 'text-purple-600' : 'text-purple-800'}`}>
                            {formatCurrency(greekProfile[selectedProduct]?.vega * 1)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
              
              {/* Theta Analysis Table */}
              <Card>
                <CardHeader>
                  <CardTitle>Theta By Expiry Month</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Month</th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Theta</th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">% of Total</th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Daily ($)</th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Weekly ($)</th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Vega/Theta</th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {monthlyData.map((month, index) => {
                          // Calculate time decay for different periods
                          const dailyDecay = month.theta / 365;
                          const weeklyDecay = month.theta / 52;
                          // Calculate percentage of total theta
                          const percentOfTotal = greekProfile[selectedProduct]?.theta !== 0 ? 
                            (month.theta / greekProfile[selectedProduct]?.theta) * 100 : 0;
                          // Calculate vega/theta ratio (higher is better for long vol)
                          const vegaThetaRatio = Math.abs(month.theta) > 0.01 ? 
                            (month.vega / Math.abs(month.theta)) : 0;
                            
                          return (
                            <tr key={index} className={selectedMonth === month.month ? 'bg-red-50' : ''}>
                              <td className="px-4 py-2 whitespace-nowrap text-sm font-medium text-gray-900">
                                {month.monthName}
                              </td>
                              <td className={`px-4 py-2 whitespace-nowrap text-sm text-right ${month.theta >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                {formatNumber(month.theta, 2)}
                              </td>
                              <td className="px-4 py-2 whitespace-nowrap text-sm text-right">
                                {percentOfTotal.toFixed(1)}%
                              </td>
                              <td className={`px-4 py-2 whitespace-nowrap text-sm text-right ${dailyDecay >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                {formatCurrency(dailyDecay)}
                              </td>
                              <td className={`px-4 py-2 whitespace-nowrap text-sm text-right ${weeklyDecay >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                {formatCurrency(weeklyDecay)}
                              </td>
                              <td className="px-4 py-2 whitespace-nowrap text-sm text-right">
                                {formatNumber(vegaThetaRatio, 2)}
                              </td>
                            </tr>
                          );
                        })}
                        {/* Totals row */}
                        <tr className="bg-gray-50 font-medium">
                          <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-gray-900">
                            TOTAL
                          </td>
                          <td className={`px-4 py-2 whitespace-nowrap text-sm font-bold text-right ${greekProfile[selectedProduct]?.theta >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                            {formatNumber(greekProfile[selectedProduct]?.theta, 2)}
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-right">
                            100.0%
                          </td>
                          <td className={`px-4 py-2 whitespace-nowrap text-sm font-bold text-right ${greekProfile[selectedProduct]?.theta / 365 >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                            {formatCurrency(greekProfile[selectedProduct]?.theta / 365)}
                          </td>
                          <td className={`px-4 py-2 whitespace-nowrap text-sm font-bold text-right ${greekProfile[selectedProduct]?.theta / 52 >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                            {formatCurrency(greekProfile[selectedProduct]?.theta / 52)}
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-right">
                            {Math.abs(greekProfile[selectedProduct]?.theta) > 0.01 ? 
                              formatNumber(greekProfile[selectedProduct]?.vega / Math.abs(greekProfile[selectedProduct]?.theta), 2) : '0.00'}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
};

export default EnhancedDashboard;