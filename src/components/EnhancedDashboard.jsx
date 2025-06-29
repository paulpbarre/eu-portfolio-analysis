import React, { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from './ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import Papa from 'papaparse';

/**
 * Enhanced Dashboard component with better organization and more detailed analysis
 */
const EnhancedDashboard = ({ onDataLoaded, selectedFile, manifestUpdateTrigger }) => {
  // State for data and selections
  const [positions, setPositions] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [selectedMonth, setSelectedMonth] = useState(null);
  const [greekProfile, setGreekProfile] = useState({});
  const [marketData, setMarketData] = useState(null);
  const [availableMonths, setAvailableMonths] = useState([]);
  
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
        
        // Filter VOL positions
        const volPositions = posResult.data.filter(row => 
          row.portfolio && row.subportfolio && 
          (row.subportfolio.toUpperCase().includes('VOL') || 
           (posResult.data.filter(r => r.subportfolio && r.subportfolio.toUpperCase().includes('VOL')).length === 0))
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
        
        console.log(`Filtered out ${volPositions.length - activePositions.length} expired positions`);
        setPositions(activePositions);
        
        // Notify parent component
        if (onDataLoaded) {
          onDataLoaded(volPositions);
        }
        
        // Extract available months for filtering
        const months = [...new Set(volPositions
          .map(pos => pos.contract_month)
          .filter(Boolean))];
        setAvailableMonths(months);
        if (months.length > 0) {
          setSelectedMonth(months[0]);
        }
        
        // Set default product selection
        if (volPositions.length > 0) {
          const products = [...new Set(volPositions.map(p => p.product_name))];
          setSelectedProduct(products[0]);
        }
        
        // Calculate greek profiles
        const profiles = processGreekProfiles(volPositions);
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
      'F': 'January', 'G': 'February', 'H': 'March', 'J': 'April',
      'K': 'May', 'M': 'June', 'N': 'July', 'Q': 'August',
      'U': 'September', 'V': 'October', 'X': 'November', 'Z': 'December'
    };
    
    if (monthCode.length > 0) {
      const monthLetter = monthCode.charAt(0);
      const year = monthCode.slice(-2);
      if (monthCodes[monthLetter]) {
        return `${monthCodes[monthLetter]} 20${year}`;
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
          {/* Month selector */}
          <select 
            className="px-4 py-2 border rounded-lg"
            value={selectedMonth || ''}
            onChange={(e) => setSelectedMonth(e.target.value || null)}
          >
            <option value="">All Months</option>
            {expiryMonths.map(month => (
              <option key={month} value={month}>{formatMonthName(month)}</option>
            ))}
          </select>
          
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
      
      {/* Main summary card */}
      <Card className="mb-4">
        <CardHeader>
          <CardTitle className="flex justify-between">
            <span>
              {selectedProduct} 
              {selectedMonth ? ` - ${formatMonthName(selectedMonth)}` : ' - All Months'}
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
              <div className="text-xl font-bold">{getMetricByMonth('delta').toFixed(2)}</div>
            </div>
            <div className="p-4 bg-green-50 rounded-lg">
              <div className="text-sm text-gray-600">Gamma</div>
              <div className="text-xl font-bold">{getMetricByMonth('gamma').toFixed(4)}</div>
            </div>
            <div className="p-4 bg-purple-50 rounded-lg">
              <div className="text-sm text-gray-600">Vega</div>
              <div className="text-xl font-bold">{getMetricByMonth('vega').toFixed(2)}</div>
            </div>
            <div className="p-4 bg-red-50 rounded-lg">
              <div className="text-sm text-gray-600">Theta</div>
              <div className="text-xl font-bold">{getMetricByMonth('theta').toFixed(2)}</div>
            </div>
            <div className="p-4 bg-amber-50 rounded-lg">
              <div className="text-sm text-gray-600">Position Size</div>
              <div className="text-xl font-bold">
                {getFilteredPositions().reduce((sum, pos) => sum + (pos.active_lots || 0), 0)} lots
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
      
      {/* Main tabs for analysis sections */}
      {selectedProduct && (
        <Tabs defaultValue="overview" className="space-y-4">
          <TabsList className="grid grid-cols-6 w-full">
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="delta">Delta</TabsTrigger>
            <TabsTrigger value="gamma">Gamma</TabsTrigger>
            <TabsTrigger value="vega">Vega</TabsTrigger>
            <TabsTrigger value="theta">Theta</TabsTrigger>
            <TabsTrigger value="scenarios">Scenarios</TabsTrigger>
          </TabsList>
          
          {/* OVERVIEW TAB */}
          <TabsContent value="overview">
            <div className="grid grid-cols-2 gap-4">
              {/* Strike Distribution Table */}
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
                            <span className="text-red-600">Puts (Lots)</span>
                          </th>
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Total Lots
                          </th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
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
                                  total: 0 
                                };
                              }
                              
                              // Handle position sign (negative for sold, positive for bought)
                              const positionSign = pos.position_sign === 'S' ? -1 : 1;
                              const lots = (pos.active_lots || 0) * positionSign;
                              
                              if (pos.derivative_type === 'VANILLA_CALL') {
                                strikeMonthMap[key].calls += lots;
                              } else if (pos.derivative_type === 'VANILLA_PUT') {
                                strikeMonthMap[key].puts += lots;
                              }
                              
                              // Use absolute value for total lots count, but keep track of direction
                              strikeMonthMap[key].total += Math.abs(lots);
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
                                  totalLots: 0
                                };
                              }
                              monthGroups[data.month].strikes.push(data);
                              monthGroups[data.month].totalCalls += data.calls;
                              monthGroups[data.month].totalPuts += data.puts;
                              monthGroups[data.month].totalLots += data.total;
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
                                  {parseFloat(monthGroup.totalCalls).toFixed(2)}
                                </td>
                                <td className={`px-4 py-2 whitespace-nowrap text-sm text-right font-medium ${monthGroup.totalPuts >= 0 ? 'text-red-600' : 'text-red-800'}`}>
                                  {parseFloat(monthGroup.totalPuts).toFixed(2)}
                                </td>
                                <td className="px-4 py-2 whitespace-nowrap text-sm text-right font-medium">
                                  {parseFloat(monthGroup.totalLots).toFixed(2)}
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
                                  {parseFloat(data.calls).toFixed(2)}
                                </td>
                                <td className={`px-4 py-2 whitespace-nowrap text-sm text-right ${data.puts >= 0 ? 'text-red-600' : 'text-red-800'}`}>
                                  {parseFloat(data.puts).toFixed(2)}
                                </td>
                                <td className="px-4 py-2 whitespace-nowrap text-sm text-right font-medium">
                                  {parseFloat(data.total).toFixed(2)}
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
                              .reduce((sum, pos) => sum + (pos.active_lots || 0), 0)}
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-right text-red-600">
                            {positions
                              .filter(pos => pos.product_name === selectedProduct && pos.derivative_type === 'VANILLA_PUT' && pos.strike !== null)
                              .reduce((sum, pos) => sum + (pos.active_lots || 0), 0)}
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-right">
                            {positions
                              .filter(pos => pos.product_name === selectedProduct && pos.strike !== null)
                              .reduce((sum, pos) => sum + (pos.active_lots || 0), 0)}
                          </td>
                        </tr>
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
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">Days To Expiry</th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {monthlyData.map((month, index) => {
                          // Calculate days to expiry (estimated from month codes)
                          const monthValue = getMonthValue(month.month);
                          const today = new Date();
                          const currentMonth = today.getMonth() + 1;
                          const currentYear = today.getFullYear() - 2000;
                          const currentMonthValue = (currentYear * 12) + currentMonth;
                          const daysToExpiry = Math.max(0, (monthValue - currentMonthValue) * 30);
                          
                          return (
                            <tr key={index} className={selectedMonth === month.month ? 'bg-blue-50' : ''}>
                              <td className="px-4 py-2 whitespace-nowrap text-sm font-medium text-gray-900">
                                {month.monthName}
                              </td>
                              <td className={`px-4 py-2 whitespace-nowrap text-sm text-right ${month.delta >= 0 ? 'text-blue-600' : 'text-blue-800'}`}>
                                {month.delta.toFixed(2)}
                              </td>
                              <td className={`px-4 py-2 whitespace-nowrap text-sm text-right ${month.gamma >= 0 ? 'text-green-600' : 'text-green-800'}`}>
                                {month.gamma.toFixed(4)}
                              </td>
                              <td className={`px-4 py-2 whitespace-nowrap text-sm text-right ${month.vega >= 0 ? 'text-purple-600' : 'text-purple-800'}`}>
                                {month.vega.toFixed(2)}
                              </td>
                              <td className={`px-4 py-2 whitespace-nowrap text-sm text-right ${month.theta >= 0 ? 'text-red-600' : 'text-red-800'}`}>
                                {month.theta.toFixed(2)}
                              </td>
                              <td className="px-4 py-2 whitespace-nowrap text-sm text-right">
                                {daysToExpiry} days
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
                            {greekProfile[selectedProduct]?.delta.toFixed(2)}
                          </td>
                          <td className={`px-4 py-2 whitespace-nowrap text-sm font-bold text-right ${greekProfile[selectedProduct]?.gamma >= 0 ? 'text-green-600' : 'text-green-800'}`}>
                            {greekProfile[selectedProduct]?.gamma.toFixed(4)}
                          </td>
                          <td className={`px-4 py-2 whitespace-nowrap text-sm font-bold text-right ${greekProfile[selectedProduct]?.vega >= 0 ? 'text-purple-600' : 'text-purple-800'}`}>
                            {greekProfile[selectedProduct]?.vega.toFixed(2)}
                          </td>
                          <td className={`px-4 py-2 whitespace-nowrap text-sm font-bold text-right ${greekProfile[selectedProduct]?.theta >= 0 ? 'text-red-600' : 'text-red-800'}`}>
                            {greekProfile[selectedProduct]?.theta.toFixed(2)}
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-right">
                            -
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
              
              {/* Portfolio Metrics */}
              <Card className="col-span-2">
                <CardHeader>
                  <CardTitle>Volatility Profile
                    {selectedMonth && ` - ${formatMonthName(selectedMonth)}`}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 gap-4">
                    {/* Implied Vol Curve */}
                    <div>
                      <h3 className="text-lg font-semibold mb-2">Implied Volatility Curve</h3>
                      <div className="h-64">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart 
                            data={getVolatilityCurve()}
                            margin={{ top: 5, right: 30, left: 20, bottom: 30 }}
                          >
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis 
                              dataKey="strike" 
                              label={{ value: 'Strike Price', position: 'bottom', offset: 10 }}
                            />
                            <YAxis 
                              label={{ value: 'Implied Volatility (%)', angle: -90, position: 'insideLeft' }}
                              domain={['auto', 'auto']}
                            />
                            <Tooltip 
                              formatter={(value, name) => [`${value.toFixed(1)}%`, 'Implied Volatility']}
                              labelFormatter={(strike) => {
                                const point = getVolatilityCurve().find(p => p.strike === strike);
                                return `Strike: ${strike}\nType: ${point?.type || ''}\nMoneyness: ${point?.moneyness?.toFixed(2) || ''}`;
                              }}
                            />
                            <Legend verticalAlign="top" height={36} />
                            <Line 
                              type="monotone" 
                              dataKey="impliedVol" 
                              stroke="#8b5cf6"
                              name="Implied Vol (%)"
                              dot={{ fill: '#8b5cf6', r: 4 }}
                              activeDot={{ r: 6 }}
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
                    
                    {/* Moneyness vs IV */}
                    <div>
                      <h3 className="text-lg font-semibold mb-2">Moneyness vs. Implied Volatility</h3>
                      <div className="h-64">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart 
                            data={getVolatilityCurve()}
                            margin={{ top: 5, right: 30, left: 20, bottom: 30 }}
                          >
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis 
                              dataKey="moneyness" 
                              label={{ value: 'Moneyness (Strike/Spot)', position: 'bottom', offset: 10 }}
                              domain={[0.7, 1.3]}
                            />
                            <YAxis 
                              label={{ value: 'Implied Volatility (%)', angle: -90, position: 'insideLeft' }}
                            />
                            <Tooltip 
                              formatter={(value, name) => [`${value.toFixed(1)}%`, 'Implied Volatility']}
                              labelFormatter={(moneyness) => `Moneyness: ${parseFloat(moneyness).toFixed(2)}`}
                            />
                            <Legend verticalAlign="top" height={36} />
                            <Line 
                              type="monotone" 
                              dataKey="impliedVol" 
                              stroke="#8b5cf6"
                              name="Implied Vol (%)"
                              dot={{ fill: '#8b5cf6', r: 4 }}
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </div>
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
                            .filter(data => Math.abs(data.netDelta) > 0.001) // Filter out positions with zero delta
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
              
              {/* Delta Analysis Card */}
              <Card>
                <CardHeader>
                  <CardTitle>Delta Analysis</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="p-4 bg-blue-50 rounded-lg">
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <h3 className="text-sm font-medium text-gray-600">Net Delta</h3>
                        <p className="text-2xl font-bold text-blue-600">{greekProfile[selectedProduct]?.delta.toFixed(2)}</p>
                      </div>
                      <div>
                        <h3 className="text-sm font-medium text-gray-600">Delta Dollars</h3>
                        <p className="text-2xl font-bold text-blue-600">
                          ${(getUnderlyingPrice() * Math.abs(greekProfile[selectedProduct]?.delta)).toFixed(2)}
                        </p>
                        <p className="text-xs text-gray-500">Per 1% price move</p>
                      </div>
                    </div>
                    
                    <div className="mt-4">
                      <p className="text-sm">
                        <span className="font-medium">Delta Interpretation: </span> 
                        {greekProfile[selectedProduct]?.delta > 0 
                          ? 'Net long position that benefits from rising prices.' 
                          : greekProfile[selectedProduct]?.delta < 0
                            ? 'Net short position that benefits from falling prices.'
                            : 'Neutral position with minimal directional exposure.'}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
              
              {/* Delta Scenario Analysis - All Months */}
              <Card className="col-span-2">
                <CardHeader>
                  <CardTitle>Delta P&L Scenario Analysis - All Months</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart 
                        margin={{ top: 5, right: 50, left: 20, bottom: 30 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis 
                          type="number"
                          dataKey="priceMove" 
                          label={{ value: 'Price Move %', position: 'bottom', offset: 10 }} 
                          tickFormatter={(value) => `${value}%`}
                          domain={[-20, 20]}
                          allowDataOverflow={true}
                          ticks={[-20, -15, -10, -5, 0, 5, 10, 15, 20]}
                        />
                        <YAxis 
                          label={{ value: 'P&L Impact', angle: -90, position: 'insideLeft' }} 
                          tickFormatter={(value) => `$${Math.abs(value) < 1000 ? value : (value / 1000).toFixed(1)}${Math.abs(value) < 1000 ? '' : 'K'}`}
                        />
                        <Tooltip 
                          formatter={(value, name) => [
                            `$${Math.abs(value) < 1000 ? value : (value / 1000).toFixed(1)}${Math.abs(value) < 1000 ? '' : 'K'}`, 
                            name
                          ]}
                          labelFormatter={(value) => `Price moves ${value}%`}
                        />
                        <Legend verticalAlign="top" height={36} />
                        
                        {/* Total delta line removed as requested */}
                        
                        {/* Lines for each month */}
                        {monthlyData.map((month, index) => {
                          // Generate scenario data for this month only
                          const monthScenarios = generateScenarioAnalysis(month.month);
                          const colors = ['#22c55e', '#f59e0b', '#8b5cf6', '#ec4899', '#f97316', '#06b6d4'];
                          const color = colors[index % colors.length];
                          
                          return (
                            <Line 
                              key={index}
                              data={monthScenarios}
                              type="monotone" 
                              dataKey="deltaEffect" 
                              stroke={color}
                              name={month.monthName} 
                              strokeWidth={1.5}
                              strokeDasharray={index % 2 === 0 ? "3 3" : ""}
                            />
                          );
                        })}
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                  
                  {/* Scenario Table - Restructured with % price move as column and month as row */}
                  <div className="mt-6 overflow-x-auto">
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
              
              {/* Gamma Scenario Analysis */}
              <Card className="col-span-2">
                <CardHeader>
                  <CardTitle>Gamma P&L Scenario Analysis
                    {selectedMonth && ` - ${formatMonthName(selectedMonth)}`}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart 
                        data={generateScenarioAnalysis(selectedMonth)}
                        margin={{ top: 5, right: 30, left: 20, bottom: 30 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis 
                          dataKey="priceMove" 
                          label={{ value: 'Price Move %', position: 'bottom', offset: 10 }} 
                          tickFormatter={(value) => `${value}%`}
                        />
                        <YAxis 
                          label={{ value: 'P&L Impact', angle: -90, position: 'insideLeft' }} 
                          tickFormatter={(value) => `$${Math.abs(value) < 1000 ? value : (value / 1000).toFixed(1)}${Math.abs(value) < 1000 ? '' : 'K'}`}
                        />
                        <Tooltip 
                          formatter={(value, name) => [
                            `$${Math.abs(value) < 1000 ? value : (value / 1000).toFixed(1)}${Math.abs(value) < 1000 ? '' : 'K'}`, 
                            name
                          ]}
                          labelFormatter={(value) => `Price moves ${value}%`}
                        />
                        <Legend verticalAlign="top" height={36} />
                        <Line 
                          type="monotone" 
                          dataKey="gammaEffect" 
                          stroke="#22c55e" 
                          name="Gamma Effect" 
                          strokeWidth={2.5}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
          
          {/* VEGA TAB */}
          <TabsContent value="vega">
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
                          <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">5% Vol Move ($)</th>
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
                                {month.vega.toFixed(2)}
                              </td>
                              <td className="px-4 py-2 whitespace-nowrap text-sm text-right">
                                {percentOfTotal.toFixed(1)}%
                              </td>
                              <td className={`px-4 py-2 whitespace-nowrap text-sm text-right ${onePercentMove >= 0 ? 'text-purple-600' : 'text-purple-800'}`}>
                                ${onePercentMove.toFixed(2)}
                              </td>
                              <td className={`px-4 py-2 whitespace-nowrap text-sm text-right ${fivePercentMove >= 0 ? 'text-purple-600' : 'text-purple-800'}`}>
                                ${fivePercentMove.toFixed(2)}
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
                            {greekProfile[selectedProduct]?.vega.toFixed(2)}
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-right">
                            100.0%
                          </td>
                          <td className={`px-4 py-2 whitespace-nowrap text-sm font-bold text-right ${greekProfile[selectedProduct]?.vega * 1 >= 0 ? 'text-purple-600' : 'text-purple-800'}`}>
                            ${(greekProfile[selectedProduct]?.vega * 1).toFixed(2)}
                          </td>
                          <td className={`px-4 py-2 whitespace-nowrap text-sm font-bold text-right ${greekProfile[selectedProduct]?.vega * 5 >= 0 ? 'text-purple-600' : 'text-purple-800'}`}>
                            ${(greekProfile[selectedProduct]?.vega * 5).toFixed(2)}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
              
              {/* Vega P&L Scenario Table */}
              <Card>
                <CardHeader>
                  <CardTitle>Vega P&L Scenarios - All Months</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Month</th>
                          {[-10, -5, 0, 5, 10].map((volMove, index) => (
                            <th key={index} className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                              {volMove > 0 ? '+' : ''}{volMove} Vol Points
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {/* Show each month as a row */}
                        {monthlyData.map((month, mIndex) => {
                          return (
                            <tr key={mIndex}>
                              <td className="px-4 py-2 whitespace-nowrap text-sm font-medium text-gray-900">
                                {month.monthName}
                              </td>
                              
                              {/* Vega impact for each vol scenario */}
                              {[-10, -5, 0, 5, 10].map((volMove, vIndex) => {
                                const vegaImpact = month.vega * volMove / 100;
                                
                                return (
                                  <td key={vIndex} className={`px-4 py-2 whitespace-nowrap text-sm text-right ${vegaImpact >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                    ${vegaImpact.toFixed(2)}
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
                          
                          {/* Total impact for each vol scenario */}
                          {[-10, -5, 0, 5, 10].map((volMove, index) => {
                            const totalVega = greekProfile[selectedProduct]?.vega || 0;
                            const totalImpact = totalVega * volMove / 100;
                            
                            return (
                              <td key={index} className={`px-4 py-2 whitespace-nowrap text-sm font-bold text-right ${totalImpact >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                ${totalImpact.toFixed(2)}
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
          
          {/* THETA TAB */}
          <TabsContent value="theta">
            <div className="grid grid-cols-2 gap-4">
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
                                {month.theta.toFixed(2)}
                              </td>
                              <td className="px-4 py-2 whitespace-nowrap text-sm text-right">
                                {percentOfTotal.toFixed(1)}%
                              </td>
                              <td className={`px-4 py-2 whitespace-nowrap text-sm text-right ${dailyDecay >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                ${dailyDecay.toFixed(2)}
                              </td>
                              <td className={`px-4 py-2 whitespace-nowrap text-sm text-right ${weeklyDecay >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                ${weeklyDecay.toFixed(2)}
                              </td>
                              <td className="px-4 py-2 whitespace-nowrap text-sm text-right">
                                {vegaThetaRatio.toFixed(2)}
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
                            {greekProfile[selectedProduct]?.theta.toFixed(2)}
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-right">
                            100.0%
                          </td>
                          <td className={`px-4 py-2 whitespace-nowrap text-sm font-bold text-right ${greekProfile[selectedProduct]?.theta / 365 >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                            ${(greekProfile[selectedProduct]?.theta / 365).toFixed(2)}
                          </td>
                          <td className={`px-4 py-2 whitespace-nowrap text-sm font-bold text-right ${greekProfile[selectedProduct]?.theta / 52 >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                            ${(greekProfile[selectedProduct]?.theta / 52).toFixed(2)}
                          </td>
                          <td className="px-4 py-2 whitespace-nowrap text-sm font-bold text-right">
                            {Math.abs(greekProfile[selectedProduct]?.theta) > 0.01 ? 
                              (greekProfile[selectedProduct]?.vega / Math.abs(greekProfile[selectedProduct]?.theta)).toFixed(2) : '0.00'}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
              
              {/* Time Decay Analysis */}
              <Card>
                <CardHeader>
                  <CardTitle>Daily Time Decay Impact
                    {selectedMonth && ` - ${formatMonthName(selectedMonth)}`}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-64 flex items-center justify-center">
                    <div className="text-center">
                      <div className="text-6xl font-bold text-red-500">
                        ${(getMetricByMonth('theta') / 365).toFixed(2)}
                      </div>
                      <div className="text-gray-500 mt-2">Daily P&L Impact</div>
                      <div className="text-xl mt-4">
                        ${(getMetricByMonth('theta') / 52).toFixed(2)} per week
                      </div>
                      <div className="text-xl mt-2">
                        ${(getMetricByMonth('theta') / 12).toFixed(2)} per month
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
              
              {/* Theta/Vega Ratio */}
              <Card className="col-span-2">
                <CardHeader>
                  <CardTitle>Theta Metrics</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-3 gap-4">
                    <div className="p-4 bg-red-50 rounded-lg">
                      <div className="text-sm text-gray-600">Total Theta Exposure</div>
                      <div className="text-xl font-bold">
                        ${getMetricByMonth('theta').toFixed(2)}
                      </div>
                    </div>
                    <div className="p-4 bg-red-50 rounded-lg">
                      <div className="text-sm text-gray-600">Theta-Weighted Maturity</div>
                      <div className="text-xl font-bold">
                        {calculateWeightedMaturity('theta').toFixed(1)} months
                      </div>
                    </div>
                    <div className="p-4 bg-red-50 rounded-lg">
                      <div className="text-sm text-gray-600">Vega/Theta Ratio</div>
                      <div className="text-xl font-bold">
                        {(getMetricByMonth('vega') / (Math.abs(getMetricByMonth('theta')) || 1)).toFixed(2)}
                      </div>
                      <div className="text-xs text-gray-500">
                        Higher is better for long vol positions
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>
          
          {/* SCENARIOS TAB */}
          <TabsContent value="scenarios">
            <div className="grid grid-cols-1 gap-4">
              {/* Comprehensive Scenario Analysis */}
              <Card>
                <CardHeader>
                  <CardTitle>P&L Scenario Analysis
                    {selectedMonth && ` - ${formatMonthName(selectedMonth)}`}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-80">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart 
                        data={generateScenarioAnalysis(selectedMonth)}
                        margin={{ top: 5, right: 30, left: 20, bottom: 30 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis 
                          dataKey="priceMove" 
                          label={{ value: 'Price Move %', position: 'bottom', offset: 10 }} 
                          tickFormatter={(value) => `${value}%`}
                        />
                        <YAxis 
                          label={{ value: 'P&L Impact', angle: -90, position: 'insideLeft' }} 
                          tickFormatter={(value) => `$${Math.abs(value) < 1000 ? value : (value / 1000).toFixed(1)}${Math.abs(value) < 1000 ? '' : 'K'}`}
                        />
                        <Tooltip 
                          formatter={(value, name) => [
                            `$${Math.abs(value) < 1000 ? value : (value / 1000).toFixed(1)}${Math.abs(value) < 1000 ? '' : 'K'}`, 
                            name
                          ]}
                          labelFormatter={(value) => `Price moves ${value}%`}
                        />
                        <Legend verticalAlign="top" height={36} />
                        <Line 
                          type="monotone" 
                          dataKey="pnl" 
                          stroke="#000000" 
                          name="Total P&L" 
                          strokeWidth={2.5}
                        />
                        <Line 
                          type="monotone" 
                          dataKey="deltaEffect" 
                          stroke="#3b82f6" 
                          name="Delta Effect" 
                          strokeWidth={1.5}
                        />
                        <Line 
                          type="monotone" 
                          dataKey="gammaEffect" 
                          stroke="#22c55e" 
                          name="Gamma Effect" 
                          strokeWidth={1.5}
                        />
                        <Line 
                          type="monotone" 
                          dataKey="thetaEffect" 
                          stroke="#ef4444" 
                          name="Theta Effect" 
                          strokeWidth={1.5}
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
              
              {/* Scenario Table */}
              <Card>
                <CardHeader>
                  <CardTitle>Scenario Analysis Table
                    {selectedMonth && ` - ${formatMonthName(selectedMonth)}`}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Effect</th>
                          {[-20, -15, -10, -5, 0, 5, 10, 15, 20].map((priceMove, index) => (
                            <th key={index} className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                              {priceMove > 0 ? '+' : ''}{priceMove}%
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {/* Delta Effect Row */}
                        <tr>
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 bg-blue-50">
                            Delta P&L
                          </td>
                          {generateScenarioAnalysis(selectedMonth)
                            .filter(scenario => [-20, -15, -10, -5, 0, 5, 10, 15, 20].includes(scenario.priceMove))
                            .map((scenario, index) => (
                              <td key={index} className={`px-6 py-4 whitespace-nowrap text-sm text-right ${parseFloat(scenario.deltaEffect) >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                ${scenario.deltaEffect}
                              </td>
                            ))}
                        </tr>
                        
                        {/* Gamma Effect Row */}
                        <tr>
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 bg-green-50">
                            Gamma P&L
                          </td>
                          {generateScenarioAnalysis(selectedMonth)
                            .filter(scenario => [-20, -15, -10, -5, 0, 5, 10, 15, 20].includes(scenario.priceMove))
                            .map((scenario, index) => (
                              <td key={index} className={`px-6 py-4 whitespace-nowrap text-sm text-right ${parseFloat(scenario.gammaEffect) >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                ${scenario.gammaEffect}
                              </td>
                            ))}
                        </tr>
                        
                        {/* Theta Effect Row */}
                        <tr>
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 bg-red-50">
                            Theta P&L
                          </td>
                          {generateScenarioAnalysis(selectedMonth)
                            .filter(scenario => [-20, -15, -10, -5, 0, 5, 10, 15, 20].includes(scenario.priceMove))
                            .map((scenario, index) => (
                              <td key={index} className={`px-6 py-4 whitespace-nowrap text-sm text-right ${parseFloat(scenario.thetaEffect) >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                ${scenario.thetaEffect}
                              </td>
                            ))}
                        </tr>
                        
                        {/* Total P&L Row */}
                        <tr className="font-bold bg-gray-50">
                          <td className="px-6 py-4 whitespace-nowrap text-sm font-bold text-gray-900">
                            TOTAL P&L
                          </td>
                          {generateScenarioAnalysis(selectedMonth)
                            .filter(scenario => [-20, -15, -10, -5, 0, 5, 10, 15, 20].includes(scenario.priceMove))
                            .map((scenario, index) => (
                              <td key={index} className={`px-6 py-4 whitespace-nowrap text-sm font-bold text-right ${parseFloat(scenario.pnl) >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                ${scenario.pnl}
                              </td>
                            ))}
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