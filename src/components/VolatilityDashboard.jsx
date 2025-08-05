import React, { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from './ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from './ui/tabs';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ComposedChart } from 'recharts';
import Papa from 'papaparse';
import _ from 'lodash';

const VolatilityDashboard = ({ onDataLoaded }) => {
  const [positions, setPositions] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [greekProfile, setGreekProfile] = useState({});
  const [marketData, setMarketData] = useState(null);
  
  useEffect(() => {
    const loadData = async () => {
      try {
        // Load position data using fetch instead of window.fs.readFile
        const response = await fetch('/data/daily/Position_and_PnL_Report.csv');
        const posResponse = await response.text();
        const posResult = Papa.parse(posResponse, {
          header: true,
          dynamicTyping: true,
          skipEmptyLines: true
        });
        
        // Log data for debugging
        console.log('CSV Data:', posResult.data);
        console.log('Unique portfolios:', [...new Set(posResult.data.map(row => row.portfolio))]);
        console.log('Unique subportfolios:', [...new Set(posResult.data.map(row => row.subportfolio))]);
        console.log('Unique products:', [...new Set(posResult.data.map(row => row.product_name))]);
        console.log('Sample row:', posResult.data[0]);
        
        // Filter VOL positions from PROPUK1 portfolio only
        const volPositions = posResult.data.filter(row => 
          row.portfolio && row.subportfolio && 
          row.portfolio === 'PROPUK1' &&  // Only PROPUK1 portfolio
          (row.subportfolio.toUpperCase().includes('VOL') || 
           // Include all positions if we don't have any VOL subportfolios
           (posResult.data.filter(r => r.subportfolio && r.subportfolio.toUpperCase().includes('VOL')).length === 0))
        );
        
        setPositions(volPositions);
        // Notify parent component of loaded positions
        if (onDataLoaded) {
          onDataLoaded(volPositions);
        }
        
        if (volPositions.length > 0) {
          setSelectedProduct(volPositions[0].product_name);
        }
        
        // Calculate greek profiles
        const profiles = processGreekProfiles(volPositions);
        setGreekProfile(profiles);

        // Try to load market data if available using fetch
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
            console.warn('Market data not available, using defaults');
          }
        } catch (error) {
          console.warn('Market data not available:', error);
        }
      } catch (error) {
        console.error('Error loading data:', error);
      }
    };
    
    loadData();
  }, []);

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

const normCDF = (x) => {
  const t = 1 / (1 + 0.2316419 * Math.abs(x));
  const d = 0.3989423 * Math.exp(-x * x / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return x > 0 ? 1 - p : p;
};

const calculateDaysToExpiry = (maturityDate) => {
  if (!maturityDate) return 0;
  const [day, month, year] = maturityDate.split('/');
  const expiry = new Date(year, month - 1, day);
  const today = new Date();
  return Math.max(0, Math.ceil((expiry - today) / (1000 * 60 * 60 * 24)));
};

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
      
      // Process monthly profiles
      const month = pos.contract_month?.split('.')[0] || 'Unknown';
      
      // active_lots already includes the sign (negative for sold positions)
      const signedLots = pos.active_lots || 0;
      
      if (strike && impliedVol) {
        profiles[pos.product_name].optionMetrics.push({
          strike,
          impliedVol,
          daysToExpiry,
          type: pos.derivative_type,
          lots: signedLots,
          month: month
        });
      }
      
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

  const generateScenarioAnalysis = () => {
    if (!selectedProduct || !greekProfile[selectedProduct]) return [];
    
    const profile = greekProfile[selectedProduct];
    const scenarios = [];
    
    // Generate price move scenarios
    for (let move = -20; move <= 20; move += 2) {
      const priceChange = move / 100;
      const pnl = (profile.delta * priceChange) + 
                 (0.5 * profile.gamma * priceChange * priceChange) +
                 (profile.theta / 365);
      
      scenarios.push({
        priceMove: move,
        pnl: pnl.toFixed(2),
        deltaEffect: (profile.delta * priceChange).toFixed(2),
        gammaEffect: (0.5 * profile.gamma * priceChange * priceChange).toFixed(2),
        thetaEffect: (profile.theta / 365).toFixed(2)
      });
    }
    
    return scenarios;
  };

  const calculateVegaMetrics = () => {
    if (!selectedProduct || !greekProfile[selectedProduct]) return [];
    
    const profile = greekProfile[selectedProduct];
    const scenarios = [];
    
    // Generate vol scenarios
    for (let volMove = -30; volMove <= 30; volMove += 5) {
      const volChange = volMove / 100;
      const vegaPnL = profile.vega * volChange;
      
      scenarios.push({
        volMove,
        vegaPnL: vegaPnL.toFixed(2),
        cumulative: vegaPnL.toFixed(2)
      });
    }
    
    return scenarios;
  };

  const calculateVegaWeightedMaturity = () => {
    if (!selectedProduct || !greekProfile[selectedProduct]?.monthlyProfile) return 0;
    
    const monthlyProfile = greekProfile[selectedProduct].monthlyProfile;
    let totalVega = 0;
    let weightedSum = 0;
    
    Object.entries(monthlyProfile).forEach(([month, data]) => {
      const monthValue = getMonthValue(month);
      totalVega += Math.abs(data.vega);
      weightedSum += Math.abs(data.vega) * monthValue;
    });
    
    return totalVega !== 0 ? (weightedSum / totalVega) : 0;
  };

  const monthlyData = selectedProduct && greekProfile[selectedProduct]?.monthlyProfile
    ? Object.entries(greekProfile[selectedProduct].monthlyProfile)
        .map(([month, data]) => ({
          month,
          ...data,
          sortValue: getMonthValue(month)
        }))
        .sort((a, b) => a.sortValue - b.sortValue)
    : [];

  return (
    <div className="p-4 space-y-4">
      <div className="flex justify-between items-center">
        <h1 className="text-2xl font-bold">Volatility Analysis Dashboard</h1>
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

      {selectedProduct && (
        <Tabs defaultValue="overview" className="space-y-4">
          <TabsList>
            <TabsTrigger value="overview">Overview</TabsTrigger>
            <TabsTrigger value="greeks">Greeks Analysis</TabsTrigger>
            <TabsTrigger value="vol">Volatility Analysis</TabsTrigger>
            <TabsTrigger value="risk">Risk Metrics</TabsTrigger>
          </TabsList>

          <TabsContent value="overview">
            {/* Add Volatility Surface Analysis */}
            <Card className="mb-4">
              <CardHeader>
                <CardTitle>Option Position Analysis</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-4">
                  {/* Strike Distribution */}
                  <div>
                    <h3 className="text-lg font-semibold mb-4">Strike Distribution - All Months</h3>
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart 
                          data={(() => {
                            const metrics = greekProfile[selectedProduct]?.optionMetrics || [];
                            const strikeMap = {};
                            
                            // Aggregate positions by strike
                            metrics.forEach(m => {
                              if (!strikeMap[m.strike]) {
                                strikeMap[m.strike] = {
                                  strike: m.strike,
                                  lots: 0,
                                  call: 0,
                                  put: 0,
                                  positions: []
                                };
                              }
                              
                              strikeMap[m.strike].lots += m.lots;
                              if (m.type === 'VANILLA_CALL') {
                                strikeMap[m.strike].call += m.lots;
                              } else if (m.type === 'VANILLA_PUT') {
                                strikeMap[m.strike].put += m.lots;
                              }
                              strikeMap[m.strike].positions.push(m);
                            });
                            
                            // Convert to array and sort by strike
                            return Object.values(strikeMap).sort((a, b) => a.strike - b.strike);
                          })() || []}
                        >
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis 
                            dataKey="strike" 
                            label={{ value: 'Strike Price', position: 'bottom', offset: 0 }}
                          />
                          <YAxis 
                            label={{ value: 'Position Size (Lots)', angle: -90, position: 'insideLeft' }}
                          />
                          <Tooltip 
                            formatter={(value, name) => [
                              `${value} lots`, 
                              name === 'call' ? 'Call Options' : 
                              name === 'put' ? 'Put Options' : 'Position Size'
                            ]}
                            content={({ active, payload, label }) => {
                              if (active && payload && payload.length > 0) {
                                const data = payload[0]?.payload;
                                const positions = data?.positions || [];
                                const monthBreakdown = {};
                                
                                positions.forEach(pos => {
                                  const key = `${pos.month} (${pos.daysToExpiry}d)`;
                                  if (!monthBreakdown[key]) {
                                    monthBreakdown[key] = { call: 0, put: 0 };
                                  }
                                  if (pos.type === 'VANILLA_CALL') {
                                    monthBreakdown[key].call += pos.lots;
                                  } else if (pos.type === 'VANILLA_PUT') {
                                    monthBreakdown[key].put += pos.lots;
                                  }
                                });
                                
                                return (
                                  <div className="bg-white p-3 border rounded shadow-lg">
                                    <p className="font-semibold">Strike: {label}</p>
                                    <p className="text-blue-600">Calls: {data?.call || 0} lots</p>
                                    <p className="text-red-600">Puts: {data?.put || 0} lots</p>
                                    <p className="font-semibold mt-2">By Month:</p>
                                    {Object.entries(monthBreakdown).map(([month, lots]) => (
                                      <p key={month} className="text-sm">
                                        {month}: {lots.call > 0 ? `${lots.call}C` : ''} {lots.put > 0 ? `${lots.put}P` : ''}
                                      </p>
                                    ))}
                                  </div>
                                );
                              }
                              return null;
                            }}
                          />
                          <Legend />
                          <Bar 
                            dataKey="call" 
                            fill="#3b82f6"
                            name="Call Options"
                            stackId="a"
                          />
                          <Bar 
                            dataKey="put" 
                            fill="#ef4444"
                            name="Put Options"
                            stackId="a"
                          />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </div>

                  {/* Implied Vol Curve */}
                  <div>
                    <h3 className="text-lg font-semibold mb-4">Implied Volatility Curve</h3>
                    <div className="h-64">
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart 
                          data={greekProfile[selectedProduct]?.optionMetrics?.map(m => ({
                            strike: m.strike,
                            impliedVol: m.impliedVol * 100,
                            daysToExpiry: m.daysToExpiry,
                            moneyness: (m.strike / (positions.find(p => p.product_name === selectedProduct)?.underlying_price || 100)).toFixed(2),
                            type: m.type === 'VANILLA_CALL' ? 'Call' : 'Put'
                          })) || []}
                        >
                          <CartesianGrid strokeDasharray="3 3" />
                          <XAxis 
                            dataKey="strike" 
                            label={{ value: 'Strike Price', position: 'bottom', offset: 0 }}
                          />
                          <YAxis 
                            label={{ value: 'Implied Volatility (%)', angle: -90, position: 'insideLeft' }}
                            domain={['auto', 'auto']}
                          />
                          <Tooltip 
                            formatter={(value, name) => [`${value.toFixed(1)}%`, 'Implied Volatility']}
                            labelFormatter={(strike) => {
                              const point = greekProfile[selectedProduct]?.optionMetrics?.find(m => m.strike === strike);
                              return `Strike: ${strike} (${point?.type || ''})\nExpiry: ${point?.daysToExpiry || ''} days\nMoneyness: ${point?.moneyness || ''}`;
                            }}
                          />
                          <Legend />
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

                  {/* Option Metrics Summary */}
                  <div className="col-span-2 grid grid-cols-4 gap-4 mt-4">
                    <div className="p-4 bg-blue-50 rounded-lg">
                      <div className="text-sm text-gray-600">Total Options</div>
                      <div className="text-xl font-bold">
                        {greekProfile[selectedProduct]?.optionMetrics?.length || 0}
                      </div>
                    </div>
                    <div className="p-4 bg-green-50 rounded-lg">
                      <div className="text-sm text-gray-600">Avg Implied Vol</div>
                      <div className="text-xl font-bold">
                        {(greekProfile[selectedProduct]?.optionMetrics?.reduce((sum, m) => sum + m.impliedVol, 0) / 
                          (greekProfile[selectedProduct]?.optionMetrics?.length || 1) * 100).toFixed(1)}%
                      </div>
                    </div>
                    <div className="p-4 bg-purple-50 rounded-lg">
                      <div className="text-sm text-gray-600">Avg Days to Expiry</div>
                      <div className="text-xl font-bold">
                        {Math.round(greekProfile[selectedProduct]?.optionMetrics?.reduce((sum, m) => sum + m.daysToExpiry, 0) / 
                          (greekProfile[selectedProduct]?.optionMetrics?.length || 1))}
                      </div>
                    </div>
                    <div className="p-4 bg-red-50 rounded-lg">
                      <div className="text-sm text-gray-600">Call/Put Ratio</div>
                      <div className="text-xl font-bold">
                        {(() => {
                          const metrics = greekProfile[selectedProduct]?.optionMetrics || [];
                          const calls = metrics.filter(m => m.type === 'VANILLA_CALL').length;
                          const puts = metrics.filter(m => m.type === 'VANILLA_PUT').length;
                          return puts ? (calls / puts).toFixed(2) : 'N/A';
                        })()}
                      </div>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
            <div className="grid grid-cols-2 gap-4">
              {/* Greek Profile Card */}
              <Card>
                <CardHeader>
                  <CardTitle>Current Greek Profile</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="p-2 bg-blue-50 rounded">
                      <div className="text-sm text-gray-600">Delta</div>
                      <div className="text-xl font-bold">{greekProfile[selectedProduct]?.delta.toFixed(2)}</div>
                    </div>
                    <div className="p-2 bg-green-50 rounded">
                      <div className="text-sm text-gray-600">Gamma</div>
                      <div className="text-xl font-bold">{greekProfile[selectedProduct]?.gamma.toFixed(2)}</div>
                    </div>
                    <div className="p-2 bg-purple-50 rounded">
                      <div className="text-sm text-gray-600">Vega</div>
                      <div className="text-xl font-bold">{greekProfile[selectedProduct]?.vega.toFixed(2)}</div>
                    </div>
                    <div className="p-2 bg-red-50 rounded">
                      <div className="text-sm text-gray-600">Theta</div>
                      <div className="text-xl font-bold">{greekProfile[selectedProduct]?.theta.toFixed(2)}</div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Term Structure Chart */}
              <Card>
                <CardHeader>
                  <CardTitle>Greek Term Structure</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={monthlyData}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis 
                          dataKey="month" 
                          label={{ value: 'Expiration Month', position: 'bottom', offset: 5 }}
                        />
                        <YAxis 
                          label={{ value: 'Greek Exposure', angle: -90, position: 'insideLeft' }}
                        />
                        <Tooltip 
                          formatter={(value, name) => [`${value.toFixed(2)}`, name]}
                          labelFormatter={(month) => {
                            // Translate futures month codes
                            const monthCodes = {
                              'F': 'January', 'G': 'February', 'H': 'March', 'J': 'April',
                              'K': 'May', 'M': 'June', 'N': 'July', 'Q': 'August',
                              'U': 'September', 'V': 'October', 'X': 'November', 'Z': 'December'
                            };
                            
                            let monthName = month;
                            if (month && month.length > 0) {
                              const monthLetter = month.charAt(0);
                              const year = month.slice(-2);
                              if (monthCodes[monthLetter]) {
                                monthName = `${monthCodes[monthLetter]} 20${year}`;
                              }
                            }
                            
                            return `Expiration: ${monthName}`;
                          }}
                        />
                        <Legend />
                        <Bar dataKey="delta" fill="#3b82f6" name="Delta" />
                        <Line type="monotone" dataKey="gamma" stroke="#22c55e" name="Gamma" />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>

              {/* PnL Scenario Analysis */}
              <Card className="col-span-2">
                <CardHeader>
                  <CardTitle>PnL Scenario Analysis</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={generateScenarioAnalysis()}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis 
                          dataKey="priceMove" 
                          label={{ value: 'Price Move %', position: 'bottom' }} 
                          tickFormatter={(value) => `${value}%`}
                        />
                        <YAxis 
                          label={{ value: 'PnL Impact', angle: -90, position: 'insideLeft' }} 
                          tickFormatter={(value) => `$${Math.abs(value) < 1000 ? value : (value / 1000).toFixed(1)}${Math.abs(value) < 1000 ? '' : 'K'}`}
                        />
                        <Tooltip 
                          formatter={(value, name) => [
                            `$${Math.abs(value) < 1000 ? value : (value / 1000).toFixed(1)}${Math.abs(value) < 1000 ? '' : 'K'}`, 
                            name
                          ]}
                          labelFormatter={(value) => `Price moves ${value}%`}
                        />
                        <Legend />
                        <Line 
                          type="monotone" 
                          dataKey="pnl" 
                          stroke="#3b82f6" 
                          name="Total PnL" 
                          strokeWidth={2.5}
                        />
                        <Line 
                          type="monotone" 
                          dataKey="deltaEffect" 
                          stroke="#22c55e" 
                          name="Delta Effect" 
                          strokeWidth={1.5}
                        />
                        <Line 
                          type="monotone" 
                          dataKey="gammaEffect" 
                          stroke="#eab308" 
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

              {/* Vega Analysis Section */}
              <Card className="col-span-2">
                <CardHeader>
                  <CardTitle>Volatility Exposure Analysis</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 gap-4">
                    {/* Vega PnL Impact */}
                    <div>
                      <h3 className="text-lg font-semibold mb-4">Vega PnL Scenarios</h3>
                      <div className="h-64">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={calculateVegaMetrics()}>
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis 
                              dataKey="volMove" 
                              label={{ value: 'Volatility Move %', position: 'bottom' }} 
                              tickFormatter={(value) => `${value}%`}
                            />
                            <YAxis 
                              label={{ value: 'PnL Impact ($)', angle: -90, position: 'insideLeft' }} 
                              tickFormatter={(value) => `$${Math.abs(value) < 1000 ? value : (value / 1000).toFixed(1)}${Math.abs(value) < 1000 ? '' : 'K'}`}
                            />
                            <Tooltip 
                              formatter={(value, name) => [
                                `$${Math.abs(value) < 1000 ? value : (value / 1000).toFixed(1)}${Math.abs(value) < 1000 ? '' : 'K'}`, 
                                'Vega PnL Impact'
                              ]}
                              labelFormatter={(value) => `Volatility ${value < 0 ? 'decreases' : 'increases'} by ${Math.abs(value)}%`}
                            />
                            <Legend />
                            <Line 
                              type="monotone" 
                              dataKey="vegaPnL" 
                              stroke="#8b5cf6" 
                              name="Vega PnL Impact" 
                              strokeWidth={2.5}
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    {/* Vega Term Structure */}
                    <div>
                      <h3 className="text-lg font-semibold mb-4">Vega Term Structure</h3>
                      <div className="h-64">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={monthlyData}>
                            <CartesianGrid strokeDasharray="3 3" />
                            <XAxis dataKey="month" />
                            <YAxis />
                            <Tooltip />
                            <Legend />
                            <Bar dataKey="vega" fill="#8b5cf6" name="Vega" />
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </div>

                    {/* Vega Metrics */}
                    <div className="col-span-2 grid grid-cols-3 gap-4 mt-4">
                      <div className="p-4 bg-purple-50 rounded-lg">
                        <div className="text-sm text-gray-600">Total Vega Exposure</div>
                        <div className="text-xl font-bold">
                          ${greekProfile[selectedProduct]?.vega.toFixed(2)}
                        </div>
                      </div>
                      <div className="p-4 bg-purple-50 rounded-lg">
                        <div className="text-sm text-gray-600">Vega-Weighted Maturity</div>
                        <div className="text-xl font-bold">
                          {calculateVegaWeightedMaturity().toFixed(1)} months
                        </div>
                      </div>
                      <div className="p-4 bg-purple-50 rounded-lg">
                        <div className="text-sm text-gray-600">5% Vol Move Impact</div>
                        <div className="text-xl font-bold">
                          ${(greekProfile[selectedProduct]?.vega * 0.05).toFixed(2)}
                        </div>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="greeks">
            <div className="grid grid-cols-2 gap-4">
              {/* Delta Analysis */}
              <Card>
                <CardHeader>
                  <CardTitle>Delta Profile by Strike</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={greekProfile[selectedProduct]?.optionMetrics || []}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="strike" />
                        <YAxis />
                        <Tooltip />
                        <Legend />
                        <Line type="monotone" dataKey="delta" stroke="#3b82f6" name="Delta" />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>

              {/* Gamma Analysis */}
              <Card>
                <CardHeader>
                  <CardTitle>Gamma Profile by Strike</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={greekProfile[selectedProduct]?.optionMetrics || []}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="strike" />
                        <YAxis />
                        <Tooltip />
                        <Legend />
                        <Line type="monotone" dataKey="gamma" stroke="#22c55e" name="Gamma" />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="vol">
            <div className="grid grid-cols-2 gap-4">
              {/* Vol Surface */}
              <Card className="col-span-2">
                <CardHeader>
                  <CardTitle>Implied Volatility Surface</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-96">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart data={greekProfile[selectedProduct]?.optionMetrics || []}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="strike" />
                        <YAxis />
                        <Tooltip />
                        <Legend />
                        <Line 
                          type="monotone" 
                          dataKey="impliedVol" 
                          stroke="#8b5cf6" 
                          name="Implied Vol"
                        />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>

              {/* Vol Skew Analysis */}
              <Card>
                <CardHeader>
                  <CardTitle>Volatility Skew Analysis</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart 
                        data={greekProfile[selectedProduct]?.optionMetrics?.map(m => ({
                          moneyness: m.strike / marketData?.spot || 1,
                          impliedVol: m.impliedVol * 100
                        })) || []}
                      >
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="moneyness" />
                        <YAxis />
                        <Tooltip />
                        <Legend />
                        <Line type="monotone" dataKey="impliedVol" stroke="#8b5cf6" name="IV (%)" />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>

              {/* Term Structure Analysis */}
              <Card>
                <CardHeader>
                  <CardTitle>Volatility Term Structure</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <LineChart 
                        data={greekProfile[selectedProduct]?.optionMetrics?.map(m => ({
                          daysToExpiry: m.daysToExpiry,
                          impliedVol: m.impliedVol * 100
                        })) || []}
                      >
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="daysToExpiry" />
                        <YAxis />
                        <Tooltip />
                        <Legend />
                        <Line type="monotone" dataKey="impliedVol" stroke="#8b5cf6" name="IV (%)" />
                      </LineChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          <TabsContent value="risk">
            <div className="grid grid-cols-2 gap-4">
              {/* Risk Metrics Summary */}
              <Card className="col-span-2">
                <CardHeader>
                  <CardTitle>Risk Metrics</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-4 gap-4">
                    <div className="p-4 bg-blue-50 rounded-lg">
                      <div className="text-sm text-gray-600">Delta Exposure</div>
                      <div className="text-xl font-bold">
                        {greekProfile[selectedProduct]?.delta.toFixed(2)}
                      </div>
                    </div>
                    <div className="p-4 bg-green-50 rounded-lg">
                      <div className="text-sm text-gray-600">Gamma Exposure</div>
                      <div className="text-xl font-bold">
                        {greekProfile[selectedProduct]?.gamma.toFixed(4)}
                      </div>
                    </div>
                    <div className="p-4 bg-purple-50 rounded-lg">
                      <div className="text-sm text-gray-600">Vega/Theta Ratio</div>
                      <div className="text-xl font-bold">
                        {(greekProfile[selectedProduct]?.vega / (greekProfile[selectedProduct]?.theta || 1)).toFixed(2)}
                      </div>
                    </div>
                    <div className="p-4 bg-red-50 rounded-lg">
                      <div className="text-sm text-gray-600">Net Premium</div>
                      <div className="text-xl font-bold">
                        ${(positions
                          .filter(p => p.product_name === selectedProduct)
                          .reduce((sum, p) => sum + (p.current_premium * p.active_lots || 0), 0)
                          ).toFixed(2)}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* Additional risk analysis components can be added here */}
            </div>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
};

export default VolatilityDashboard;
