import React, { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from './ui/card';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { blackScholes, calculateOptionGreeks, daysToYears } from '../utils/optionModels';

const PositionBuilder = ({ positions, selectedProduct }) => {
  const [existingPositions, setExistingPositions] = useState([]);
  const [whatIfPositions, setWhatIfPositions] = useState([]);
  const [newPosition, setNewPosition] = useState({
    product_name: '',
    derivative_type: 'VANILLA_CALL',
    strike: 0,
    active_lots: 1,
    maturity_date: '',
    current_premium: 0,
    underlying_price: 0
  });
  const [baseGreekProfile, setBaseGreekProfile] = useState({
    delta: 0,
    gamma: 0,
    vega: 0,
    theta: 0
  });
  const [whatIfGreekProfile, setWhatIfGreekProfile] = useState({
    delta: 0,
    gamma: 0,
    vega: 0,
    theta: 0
  });
  const [spotChange, setSpotChange] = useState(0);
  const [volChange, setVolChange] = useState(0);
  const [dayChange, setDayChange] = useState(0);
  const [pnlScenarios, setPnlScenarios] = useState([]);
  
  // Initialize with selected product positions
  useEffect(() => {
    if (positions && selectedProduct) {
      const productPositions = positions.filter(pos => 
        pos.product_name === selectedProduct
      );
      
      setExistingPositions(productPositions);
      setWhatIfPositions([...productPositions]);
      
      // Initialize new position with product data
      if (productPositions.length > 0) {
        const referencePos = productPositions[0];
        setNewPosition(prev => ({
          ...prev,
          product_name: selectedProduct,
          underlying_price: referencePos.underlying_price || 0
        }));
      }
    }
  }, [positions, selectedProduct]);
  
  // Calculate greek profiles when positions change
  useEffect(() => {
    if (existingPositions.length > 0) {
      // Calculate base greek profile
      const baseProfile = {
        delta: 0,
        gamma: 0,
        vega: 0,
        theta: 0
      };
      
      existingPositions.forEach(pos => {
        baseProfile.delta += pos.Delta_inlots || 0;
        baseProfile.gamma += pos.gamma || 0;
        baseProfile.vega += pos.vega || 0;
        baseProfile.theta += pos.theta || 0;
      });
      
      setBaseGreekProfile(baseProfile);
    }
    
    if (whatIfPositions.length > 0) {
      // Calculate what-if greek profile
      const whatIfProfile = {
        delta: 0,
        gamma: 0,
        vega: 0,
        theta: 0
      };
      
      whatIfPositions.forEach(pos => {
        whatIfProfile.delta += pos.Delta_inlots || 0;
        whatIfProfile.gamma += pos.gamma || 0;
        whatIfProfile.vega += pos.vega || 0;
        whatIfProfile.theta += pos.theta || 0;
      });
      
      setWhatIfGreekProfile(whatIfProfile);
    }
  }, [existingPositions, whatIfPositions]);
  
  // Generate PnL scenarios when profiles or scenario parameters change
  useEffect(() => {
    generatePnLScenarios();
  }, [whatIfGreekProfile, spotChange, volChange, dayChange]);
  
  // Update form fields
  const handleNewPositionChange = (e) => {
    const { name, value } = e.target;
    
    // Convert to appropriate type if needed
    const processedValue = ['strike', 'active_lots', 'current_premium', 'underlying_price'].includes(name)
      ? parseFloat(value)
      : value;
    
    setNewPosition(prev => ({
      ...prev,
      [name]: processedValue
    }));
  };
  
  // Add new position to what-if scenario
  const addNewPosition = () => {
    // Validate inputs
    if (!newPosition.strike || !newPosition.maturity_date || !newPosition.underlying_price) {
      alert('Please fill in all required fields');
      return;
    }
    
    // Calculate greeks for the new position
    const greeks = calculateOptionGreeks(newPosition);
    
    // Create new position with calculated greeks
    const position = {
      ...newPosition,
      id: Date.now(), // Unique ID for the position
      Delta_inlots: greeks.delta,
      gamma: greeks.gamma,
      vega: greeks.vega,
      theta: greeks.theta,
      implied_vol: greeks.impliedVol
    };
    
    // Add to what-if positions
    setWhatIfPositions(prev => [...prev, position]);
    
    // Reset form (keeping product name and underlying price)
    setNewPosition(prev => ({
      ...prev,
      derivative_type: 'VANILLA_CALL',
      strike: 0,
      active_lots: 1,
      maturity_date: '',
      current_premium: 0
    }));
  };
  
  // Remove a position from what-if scenario
  const removePosition = (id) => {
    setWhatIfPositions(prev => prev.filter(pos => pos.id !== id));
  };
  
  // Reset what-if scenario to original positions
  const resetPositions = () => {
    setWhatIfPositions([...existingPositions]);
    setSpotChange(0);
    setVolChange(0);
    setDayChange(0);
  };
  
  // Generate PnL scenarios for different market movements
  const generatePnLScenarios = () => {
    const scenarios = [];
    
    // Generate spot price scenarios
    for (let spotMove = -10; spotMove <= 10; spotMove += 1) {
      const priceChange = spotMove / 100;
      const scaledSpotChange = (spotChange / 100) + priceChange;
      
      // Calculate PnL components
      const deltaEffect = whatIfGreekProfile.delta * scaledSpotChange;
      const gammaEffect = 0.5 * whatIfGreekProfile.gamma * scaledSpotChange * scaledSpotChange;
      const vegaEffect = whatIfGreekProfile.vega * (volChange / 100);
      const thetaEffect = (whatIfGreekProfile.theta / 365) * dayChange;
      
      const totalEffect = deltaEffect + gammaEffect + vegaEffect + thetaEffect;
      
      scenarios.push({
        spotMove,
        totalPnL: totalEffect,
        deltaEffect,
        gammaEffect,
        vegaEffect,
        thetaEffect
      });
    }
    
    setPnlScenarios(scenarios);
  };
  
  // Calculate current PnL impact from scenario settings
  const calculateCurrentScenarioPnL = () => {
    const priceChange = spotChange / 100;
    const deltaEffect = whatIfGreekProfile.delta * priceChange;
    const gammaEffect = 0.5 * whatIfGreekProfile.gamma * priceChange * priceChange;
    const vegaEffect = whatIfGreekProfile.vega * (volChange / 100);
    const thetaEffect = (whatIfGreekProfile.theta / 365) * dayChange;
    
    return {
      total: deltaEffect + gammaEffect + vegaEffect + thetaEffect,
      delta: deltaEffect,
      gamma: gammaEffect,
      vega: vegaEffect,
      theta: thetaEffect
    };
  };
  
  // Format currency
  const formatCurrency = (value) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(value);
  };
  
  // Calculate option price for current parameters
  const calculateOptionPrice = () => {
    const { derivative_type, strike, maturity_date, underlying_price } = newPosition;
    
    if (!strike || !maturity_date || !underlying_price) {
      return 0;
    }
    
    // Parse date and calculate time to expiry
    const daysToExpiry = (() => {
      if (!maturity_date) return 0;
      const [day, month, year] = maturity_date.split('/');
      const expiry = new Date(year, month - 1, day);
      const today = new Date();
      return Math.max(0, Math.ceil((expiry - today) / (1000 * 60 * 60 * 24)));
    })();
    
    const timeToExpiry = daysToYears(daysToExpiry);
    
    // Default volatility estimate
    const volatility = 0.25;
    
    // Calculate option price
    const isCall = derivative_type === 'VANILLA_CALL';
    const price = blackScholes.price(
      underlying_price,
      strike,
      timeToExpiry,
      volatility,
      0.05,
      isCall ? 'call' : 'put'
    );
    
    return price;
  };
  
  // Auto-fill premium based on model price
  const autoFillPremium = () => {
    const price = calculateOptionPrice();
    setNewPosition(prev => ({
      ...prev,
      current_premium: price
    }));
  };
  
  // Current PnL from scenario
  const currentPnL = calculateCurrentScenarioPnL();
  
  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="flex justify-between items-center">
          <span>Interactive Position Builder</span>
          <div className="flex space-x-2">
            <button 
              onClick={resetPositions}
              className="px-3 py-1 bg-gray-200 text-gray-800 rounded text-sm"
            >
              Reset
            </button>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Position editor */}
          <div>
            <h3 className="text-lg font-semibold mb-4">Add Position</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Product
                </label>
                <input
                  type="text"
                  name="product_name"
                  value={newPosition.product_name}
                  onChange={handleNewPositionChange}
                  className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm"
                  disabled={!!selectedProduct}
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Option Type
                </label>
                <select
                  name="derivative_type"
                  value={newPosition.derivative_type}
                  onChange={handleNewPositionChange}
                  className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm"
                >
                  <option value="VANILLA_CALL">Call</option>
                  <option value="VANILLA_PUT">Put</option>
                </select>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    Strike
                  </label>
                  <input
                    type="number"
                    name="strike"
                    value={newPosition.strike || ''}
                    onChange={handleNewPositionChange}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    Lots
                  </label>
                  <input
                    type="number"
                    name="active_lots"
                    value={newPosition.active_lots || ''}
                    onChange={handleNewPositionChange}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm"
                  />
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    Expiry (DD/MM/YYYY)
                  </label>
                  <input
                    type="text"
                    name="maturity_date"
                    value={newPosition.maturity_date}
                    onChange={handleNewPositionChange}
                    placeholder="DD/MM/YYYY"
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    Underlying Price
                  </label>
                  <input
                    type="number"
                    name="underlying_price"
                    value={newPosition.underlying_price || ''}
                    onChange={handleNewPositionChange}
                    className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm"
                  />
                </div>
              </div>
              
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    Premium
                  </label>
                  <div className="flex">
                    <input
                      type="number"
                      name="current_premium"
                      value={newPosition.current_premium || ''}
                      onChange={handleNewPositionChange}
                      className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm"
                    />
                    <button
                      onClick={autoFillPremium}
                      className="ml-2 px-3 py-2 mt-1 bg-gray-100 text-gray-700 rounded border border-gray-300"
                      title="Estimate premium using Black-Scholes model"
                    >
                      Auto
                    </button>
                  </div>
                </div>
              </div>
              
              <button
                onClick={addNewPosition}
                className="w-full py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700"
              >
                Add to Scenario
              </button>
            </div>
            
            {/* Market Scenario Settings */}
            <div className="mt-8">
              <h3 className="text-lg font-semibold mb-4">Market Scenario</h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    Spot Change ({spotChange}%)
                  </label>
                  <input
                    type="range"
                    min="-20"
                    max="20"
                    step="1"
                    value={spotChange}
                    onChange={(e) => setSpotChange(parseInt(e.target.value))}
                    className="mt-1 block w-full"
                  />
                  <div className="flex justify-between text-xs text-gray-500">
                    <span>-20%</span>
                    <span>0%</span>
                    <span>+20%</span>
                  </div>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    Volatility Change ({volChange}%)
                  </label>
                  <input
                    type="range"
                    min="-50"
                    max="50"
                    step="5"
                    value={volChange}
                    onChange={(e) => setVolChange(parseInt(e.target.value))}
                    className="mt-1 block w-full"
                  />
                  <div className="flex justify-between text-xs text-gray-500">
                    <span>-50%</span>
                    <span>0%</span>
                    <span>+50%</span>
                  </div>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700">
                    Days Forward ({dayChange})
                  </label>
                  <input
                    type="range"
                    min="0"
                    max="30"
                    step="1"
                    value={dayChange}
                    onChange={(e) => setDayChange(parseInt(e.target.value))}
                    className="mt-1 block w-full"
                  />
                  <div className="flex justify-between text-xs text-gray-500">
                    <span>0</span>
                    <span>15</span>
                    <span>30</span>
                  </div>
                </div>
              </div>
              
              {/* PnL Impact Summary */}
              <div className="mt-6 p-4 bg-gray-50 rounded-lg">
                <h4 className="font-medium text-gray-700 mb-2">PnL Impact</h4>
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-sm">Delta Effect:</span>
                    <span className={`font-medium ${currentPnL.delta >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                      {formatCurrency(currentPnL.delta)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm">Gamma Effect:</span>
                    <span className={`font-medium ${currentPnL.gamma >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                      {formatCurrency(currentPnL.gamma)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm">Vega Effect:</span>
                    <span className={`font-medium ${currentPnL.vega >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                      {formatCurrency(currentPnL.vega)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm">Theta Effect:</span>
                    <span className={`font-medium ${currentPnL.theta >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                      {formatCurrency(currentPnL.theta)}
                    </span>
                  </div>
                  <div className="border-t pt-2 flex justify-between">
                    <span className="font-medium">Total:</span>
                    <span className={`font-bold ${currentPnL.total >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                      {formatCurrency(currentPnL.total)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
          
          {/* Position list and charts */}
          <div className="lg:col-span-2">
            {/* Greek profiles comparison */}
            <div className="grid grid-cols-2 gap-4 mb-6">
              <div className="p-4 bg-gray-50 rounded-lg">
                <h4 className="font-medium text-gray-700 mb-2">Current Profile</h4>
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-sm">Delta:</span>
                    <span className="font-medium">{baseGreekProfile.delta.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm">Gamma:</span>
                    <span className="font-medium">{baseGreekProfile.gamma.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm">Vega:</span>
                    <span className="font-medium">{baseGreekProfile.vega.toFixed(2)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm">Theta:</span>
                    <span className="font-medium">{baseGreekProfile.theta.toFixed(2)}</span>
                  </div>
                </div>
              </div>
              
              <div className="p-4 bg-blue-50 rounded-lg">
                <h4 className="font-medium text-gray-700 mb-2">What-If Profile</h4>
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-sm">Delta:</span>
                    <span className={`font-medium ${whatIfGreekProfile.delta !== baseGreekProfile.delta ? 'text-blue-600' : ''}`}>
                      {whatIfGreekProfile.delta.toFixed(2)}
                      {whatIfGreekProfile.delta !== baseGreekProfile.delta && (
                        <span className="ml-1 text-xs">
                          ({(whatIfGreekProfile.delta - baseGreekProfile.delta).toFixed(2)})
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm">Gamma:</span>
                    <span className={`font-medium ${whatIfGreekProfile.gamma !== baseGreekProfile.gamma ? 'text-blue-600' : ''}`}>
                      {whatIfGreekProfile.gamma.toFixed(2)}
                      {whatIfGreekProfile.gamma !== baseGreekProfile.gamma && (
                        <span className="ml-1 text-xs">
                          ({(whatIfGreekProfile.gamma - baseGreekProfile.gamma).toFixed(2)})
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm">Vega:</span>
                    <span className={`font-medium ${whatIfGreekProfile.vega !== baseGreekProfile.vega ? 'text-blue-600' : ''}`}>
                      {whatIfGreekProfile.vega.toFixed(2)}
                      {whatIfGreekProfile.vega !== baseGreekProfile.vega && (
                        <span className="ml-1 text-xs">
                          ({(whatIfGreekProfile.vega - baseGreekProfile.vega).toFixed(2)})
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm">Theta:</span>
                    <span className={`font-medium ${whatIfGreekProfile.theta !== baseGreekProfile.theta ? 'text-blue-600' : ''}`}>
                      {whatIfGreekProfile.theta.toFixed(2)}
                      {whatIfGreekProfile.theta !== baseGreekProfile.theta && (
                        <span className="ml-1 text-xs">
                          ({(whatIfGreekProfile.theta - baseGreekProfile.theta).toFixed(2)})
                        </span>
                      )}
                    </span>
                  </div>
                </div>
              </div>
            </div>
            
            {/* PnL chart */}
            <h3 className="text-lg font-semibold mb-4">PnL Scenario Analysis</h3>
            <div className="h-64 mb-6">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={pnlScenarios}
                  margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis 
                    dataKey="spotMove" 
                    label={{ value: 'Spot Price Change (%)', position: 'bottom' }}
                  />
                  <YAxis 
                    label={{ value: 'P&L Impact', angle: -90, position: 'insideLeft' }}
                  />
                  <Tooltip 
                    formatter={(value) => [formatCurrency(value), "P&L"]}
                    labelFormatter={(value) => `Spot Change: ${value}%`}
                  />
                  <Legend />
                  <Line 
                    type="monotone" 
                    dataKey="totalPnL" 
                    stroke="#3b82f6"
                    name="Total PnL" 
                    strokeWidth={2}
                  />
                  <Line 
                    type="monotone" 
                    dataKey="deltaEffect" 
                    stroke="#22c55e" 
                    name="Delta Effect"
                    strokeWidth={1} 
                    strokeDasharray="3 3"
                  />
                  <Line 
                    type="monotone" 
                    dataKey="gammaEffect" 
                    stroke="#eab308" 
                    name="Gamma Effect"
                    strokeWidth={1} 
                    strokeDasharray="3 3"
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
            
            {/* What-if positions table */}
            <h3 className="text-lg font-semibold mb-4">Scenario Positions</h3>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Type</th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Strike</th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Expiry</th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Lots</th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Delta</th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Gamma</th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Vega</th>
                    <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Actions</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {whatIfPositions.map((pos, index) => {
                    const isNewPosition = !existingPositions.some(ep => ep === pos);
                    return (
                      <tr key={index} className={isNewPosition ? 'bg-blue-50' : ''}>
                        <td className="px-3 py-2 whitespace-nowrap text-sm">
                          {pos.derivative_type === 'VANILLA_CALL' ? 'Call' : 
                          pos.derivative_type === 'VANILLA_PUT' ? 'Put' : 'Future'}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap text-sm">{pos.strike}</td>
                        <td className="px-3 py-2 whitespace-nowrap text-sm">{pos.maturity_date}</td>
                        <td className="px-3 py-2 whitespace-nowrap text-sm">{pos.active_lots}</td>
                        <td className="px-3 py-2 whitespace-nowrap text-sm">{pos.Delta_inlots?.toFixed(2) || 0}</td>
                        <td className="px-3 py-2 whitespace-nowrap text-sm">{pos.gamma?.toFixed(2) || 0}</td>
                        <td className="px-3 py-2 whitespace-nowrap text-sm">{pos.vega?.toFixed(2) || 0}</td>
                        <td className="px-3 py-2 whitespace-nowrap text-sm">
                          {isNewPosition && (
                            <button
                              onClick={() => removePosition(pos.id)}
                              className="text-xs text-red-600 hover:text-red-900"
                            >
                              Remove
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default PositionBuilder;