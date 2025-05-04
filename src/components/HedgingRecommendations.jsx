import React, { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from './ui/card';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar } from 'recharts';
import { generateHedgingStrategies, analyzeHedgingNeeds } from '../utils/hedgingOptimizer';

const HedgingRecommendations = ({ greekProfile, positions, selectedProduct }) => {
  const [hedgingNeeds, setHedgingNeeds] = useState({ needsHedging: false, message: '', priorities: [] });
  const [hedgingStrategies, setHedgingStrategies] = useState(null);
  const [selectedStrategy, setSelectedStrategy] = useState('deltaNeutral');
  const [portfolioAfterHedge, setPortfolioAfterHedge] = useState(null);
  const [spotPrice, setSpotPrice] = useState(100);
  const [hedgingPreference, setHedgingPreference] = useState({
    deltaPriority: 1,
    gammaPriority: 0.5,
    vegaPriority: 0.7,
    thetaPriority: 0.3,
    costPriority: 0.5
  });
  
  // Update spot price from positions
  useEffect(() => {
    if (positions && positions.length > 0 && selectedProduct) {
      const productPositions = positions.filter(pos => pos.product_name === selectedProduct);
      if (productPositions.length > 0) {
        const price = productPositions[0].underlying_price;
        if (price && price > 0) {
          setSpotPrice(price);
        }
      }
    }
  }, [positions, selectedProduct]);
  
  // Analyze hedging needs when greek profile changes
  useEffect(() => {
    if (greekProfile) {
      const needs = analyzeHedgingNeeds(greekProfile);
      setHedgingNeeds(needs);
      
      if (needs.needsHedging && spotPrice) {
        const strategies = generateHedgingStrategies(greekProfile, spotPrice);
        setHedgingStrategies(strategies);
      }
    }
  }, [greekProfile, spotPrice]);
  
  // Update portfolio after hedge when selected strategy changes
  useEffect(() => {
    if (hedgingStrategies && greekProfile) {
      updatePortfolioAfterHedge();
    }
  }, [hedgingStrategies, selectedStrategy]);
  
  // Handle priority sliders change
  const handlePriorityChange = (e) => {
    const { name, value } = e.target;
    setHedgingPreference(prev => ({
      ...prev,
      [name]: parseFloat(value)
    }));
  };
  
  // Generate custom hedging strategy when priorities change
  useEffect(() => {
    if (greekProfile && spotPrice) {
      // Debounce to avoid recalculating on every slider movement
      const debounceTimer = setTimeout(() => {
        // Only recalculate if we already have strategies
        if (hedgingStrategies) {
          // Re-generate strategies with custom weights
          const strategies = generateHedgingStrategies(greekProfile, spotPrice, {
            delta: hedgingPreference.deltaPriority,
            gamma: hedgingPreference.gammaPriority,
            vega: hedgingPreference.vegaPriority,
            theta: hedgingPreference.thetaPriority,
            cost: hedgingPreference.costPriority
          });
          
          setHedgingStrategies(prev => ({
            ...prev,
            custom: strategies.balanced
          }));
          
          // If custom is currently selected, update after hedge
          if (selectedStrategy === 'custom') {
            updatePortfolioAfterHedge();
          }
        }
      }, 500);
      
      return () => clearTimeout(debounceTimer);
    }
  }, [hedgingPreference, greekProfile, spotPrice]);
  
  // Update portfolio after hedge
  const updatePortfolioAfterHedge = () => {
    if (!hedgingStrategies || !greekProfile) return;
    
    // Get the selected strategy
    const strategy = hedgingStrategies[selectedStrategy];
    if (!strategy) return;
    
    // Use the first recommendation (best score)
    const bestSingleLeg = strategy.singleLeg[0];
    const bestTwoLeg = strategy.twoLeg[0];
    
    // Calculate portfolio after hedge
    if (bestSingleLeg) {
      setPortfolioAfterHedge({
        singleLeg: {
          delta: greekProfile.delta + bestSingleLeg.hedge.delta,
          gamma: greekProfile.gamma + bestSingleLeg.hedge.gamma,
          vega: greekProfile.vega + bestSingleLeg.hedge.vega,
          theta: greekProfile.theta + bestSingleLeg.hedge.theta,
          cost: bestSingleLeg.hedge.premium * Math.abs(bestSingleLeg.hedge.lots),
          reduction: {
            delta: 100 * (1 - Math.abs(greekProfile.delta + bestSingleLeg.hedge.delta) / Math.abs(greekProfile.delta || 0.0001)),
            gamma: 100 * (1 - Math.abs(greekProfile.gamma + bestSingleLeg.hedge.gamma) / Math.abs(greekProfile.gamma || 0.0001)),
            vega: 100 * (1 - Math.abs(greekProfile.vega + bestSingleLeg.hedge.vega) / Math.abs(greekProfile.vega || 0.0001)),
            theta: 100 * (1 - Math.abs(greekProfile.theta + bestSingleLeg.hedge.theta) / Math.abs(greekProfile.theta || 0.0001))
          }
        },
        twoLeg: bestTwoLeg ? {
          delta: greekProfile.delta + bestTwoLeg.hedge.delta,
          gamma: greekProfile.gamma + bestTwoLeg.hedge.gamma,
          vega: greekProfile.vega + bestTwoLeg.hedge.vega,
          theta: greekProfile.theta + bestTwoLeg.hedge.theta,
          cost: bestTwoLeg.hedge.premium,
          reduction: {
            delta: 100 * (1 - Math.abs(greekProfile.delta + bestTwoLeg.hedge.delta) / Math.abs(greekProfile.delta || 0.0001)),
            gamma: 100 * (1 - Math.abs(greekProfile.gamma + bestTwoLeg.hedge.gamma) / Math.abs(greekProfile.gamma || 0.0001)),
            vega: 100 * (1 - Math.abs(greekProfile.vega + bestTwoLeg.hedge.vega) / Math.abs(greekProfile.vega || 0.0001)),
            theta: 100 * (1 - Math.abs(greekProfile.theta + bestTwoLeg.hedge.theta) / Math.abs(greekProfile.theta || 0.0001))
          }
        } : null
      });
    }
  };
  
  // Format hedge instrument description
  const formatHedge = (hedge) => {
    if (!hedge) return '';
    
    const typeMap = {
      'call': 'Call',
      'put': 'Put',
      'future': 'Future'
    };
    
    return `${hedge.lots > 0 ? 'Buy' : 'Sell'} ${Math.abs(hedge.lots)} ${typeMap[hedge.type]} @ ${hedge.strike} (${hedge.expiry})`;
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
  
  // Prepare data for radar chart
  const prepareRadarData = (current, afterHedge) => {
    if (!current || !afterHedge) return [];
    
    // Normalize values relative to current exposures
    return [
      {
        subject: 'Delta',
        current: 100,
        afterHedge: Math.abs(afterHedge.delta) / Math.abs(current.delta || 0.0001) * 100,
        fullMark: 100
      },
      {
        subject: 'Gamma',
        current: 100,
        afterHedge: Math.abs(afterHedge.gamma) / Math.abs(current.gamma || 0.0001) * 100,
        fullMark: 100
      },
      {
        subject: 'Vega',
        current: 100,
        afterHedge: Math.abs(afterHedge.vega) / Math.abs(current.vega || 0.0001) * 100,
        fullMark: 100
      },
      {
        subject: 'Theta',
        current: 100,
        afterHedge: Math.abs(afterHedge.theta) / Math.abs(current.theta || 0.0001) * 100,
        fullMark: 100
      }
    ];
  };
  
  // Get the currently selected hedge strategy
  const getSelectedStrategy = () => {
    if (!hedgingStrategies || !selectedStrategy) return null;
    return hedgingStrategies[selectedStrategy];
  };
  
  // Get the radar chart data for the current strategy
  const radarData = portfolioAfterHedge 
    ? prepareRadarData(greekProfile, portfolioAfterHedge.singleLeg)
    : [];
    
  const currentStrategy = getSelectedStrategy();
  
  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="flex justify-between items-center">
          <span>Optimal Hedging Recommendations</span>
          <div className="flex space-x-2">
            <select
              value={selectedStrategy}
              onChange={(e) => setSelectedStrategy(e.target.value)}
              className="px-3 py-1 border rounded text-sm"
            >
              <option value="deltaNeutral">Delta Neutral</option>
              <option value="deltaGammaNeutral">Delta-Gamma Neutral</option>
              <option value="vegaNeutral">Vega Neutral</option>
              <option value="lowCost">Low Cost</option>
              <option value="balanced">Balanced</option>
              <option value="custom">Custom</option>
            </select>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent>
        {!hedgingNeeds.needsHedging ? (
          <div className="p-6 text-center">
            <p className="text-lg text-gray-600">{hedgingNeeds.message || "No significant hedging needs detected."}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Hedging needs */}
            <div>
              <h3 className="text-lg font-semibold mb-4">Hedging Needs Analysis</h3>
              <div className="p-4 bg-amber-50 rounded-lg mb-4">
                <p className="text-gray-700">{hedgingNeeds.message}</p>
              </div>
              
              <div className="space-y-3">
                {hedgingNeeds.priorities.map((priority, index) => (
                  <div 
                    key={index}
                    className={`p-3 rounded-lg border-l-4 ${
                      priority.priority === 'high' ? 'border-red-500 bg-red-50' : 'border-amber-500 bg-amber-50'
                    }`}
                  >
                    <div className="flex justify-between">
                      <span className="font-medium capitalize">{priority.greek}</span>
                      <span className={`text-xs px-2 py-0.5 rounded ${
                        priority.priority === 'high' ? 'bg-red-200 text-red-800' : 'bg-amber-200 text-amber-800'
                      }`}>
                        {priority.priority}
                      </span>
                    </div>
                    <p className="text-sm text-gray-600 mt-1">{priority.message}</p>
                  </div>
                ))}
              </div>
              
              {/* Custom hedging priorities */}
              {selectedStrategy === 'custom' && (
                <div className="mt-6">
                  <h3 className="text-lg font-semibold mb-4">Custom Hedging Priorities</h3>
                  <div className="space-y-4">
                    <div>
                      <div className="flex justify-between">
                        <label className="text-sm font-medium text-gray-700">Delta Priority</label>
                        <span className="text-sm text-gray-500">{hedgingPreference.deltaPriority.toFixed(1)}</span>
                      </div>
                      <input
                        type="range"
                        name="deltaPriority"
                        min="0"
                        max="1"
                        step="0.1"
                        value={hedgingPreference.deltaPriority}
                        onChange={handlePriorityChange}
                        className="w-full mt-1"
                      />
                    </div>
                    
                    <div>
                      <div className="flex justify-between">
                        <label className="text-sm font-medium text-gray-700">Gamma Priority</label>
                        <span className="text-sm text-gray-500">{hedgingPreference.gammaPriority.toFixed(1)}</span>
                      </div>
                      <input
                        type="range"
                        name="gammaPriority"
                        min="0"
                        max="1"
                        step="0.1"
                        value={hedgingPreference.gammaPriority}
                        onChange={handlePriorityChange}
                        className="w-full mt-1"
                      />
                    </div>
                    
                    <div>
                      <div className="flex justify-between">
                        <label className="text-sm font-medium text-gray-700">Vega Priority</label>
                        <span className="text-sm text-gray-500">{hedgingPreference.vegaPriority.toFixed(1)}</span>
                      </div>
                      <input
                        type="range"
                        name="vegaPriority"
                        min="0"
                        max="1"
                        step="0.1"
                        value={hedgingPreference.vegaPriority}
                        onChange={handlePriorityChange}
                        className="w-full mt-1"
                      />
                    </div>
                    
                    <div>
                      <div className="flex justify-between">
                        <label className="text-sm font-medium text-gray-700">Theta Priority</label>
                        <span className="text-sm text-gray-500">{hedgingPreference.thetaPriority.toFixed(1)}</span>
                      </div>
                      <input
                        type="range"
                        name="thetaPriority"
                        min="0"
                        max="1"
                        step="0.1"
                        value={hedgingPreference.thetaPriority}
                        onChange={handlePriorityChange}
                        className="w-full mt-1"
                      />
                    </div>
                    
                    <div>
                      <div className="flex justify-between">
                        <label className="text-sm font-medium text-gray-700">Cost Priority</label>
                        <span className="text-sm text-gray-500">{hedgingPreference.costPriority.toFixed(1)}</span>
                      </div>
                      <input
                        type="range"
                        name="costPriority"
                        min="0"
                        max="1"
                        step="0.1"
                        value={hedgingPreference.costPriority}
                        onChange={handlePriorityChange}
                        className="w-full mt-1"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
            
            {/* Recommended hedges */}
            <div className="lg:col-span-2">
              <h3 className="text-lg font-semibold mb-4">Recommended Hedges</h3>
              
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
                {/* Single leg */}
                <div className="p-4 bg-white rounded-lg border shadow-sm">
                  <h4 className="font-medium text-gray-800 mb-3">Single Leg Strategy</h4>
                  {currentStrategy?.singleLeg?.[0] ? (
                    <div>
                      <div className="text-sm font-medium mb-2">{formatHedge(currentStrategy.singleLeg[0].hedge)}</div>
                      <div className="grid grid-cols-2 gap-2 text-sm">
                        <div className="text-gray-600">Delta:</div>
                        <div>{currentStrategy.singleLeg[0].hedge.delta.toFixed(2)}</div>
                        
                        <div className="text-gray-600">Gamma:</div>
                        <div>{currentStrategy.singleLeg[0].hedge.gamma.toFixed(2)}</div>
                        
                        <div className="text-gray-600">Vega:</div>
                        <div>{currentStrategy.singleLeg[0].hedge.vega.toFixed(2)}</div>
                        
                        <div className="text-gray-600">Theta:</div>
                        <div>{currentStrategy.singleLeg[0].hedge.theta.toFixed(2)}</div>
                        
                        <div className="text-gray-600">Cost:</div>
                        <div className="font-medium">{formatCurrency(currentStrategy.singleLeg[0].hedge.premium * Math.abs(currentStrategy.singleLeg[0].hedge.lots))}</div>
                      </div>
                    </div>
                  ) : (
                    <div className="text-gray-500 italic">No suitable hedge found</div>
                  )}
                </div>
                
                {/* Two leg */}
                <div className="p-4 bg-white rounded-lg border shadow-sm">
                  <h4 className="font-medium text-gray-800 mb-3">Two Leg Strategy</h4>
                  {currentStrategy?.twoLeg?.[0] ? (
                    <div>
                      <div className="space-y-1 mb-2">
                        {currentStrategy.twoLeg[0].hedge.legs.map((leg, idx) => (
                          <div key={idx} className="text-sm font-medium">
                            {idx + 1}. {formatHedge(leg)}
                          </div>
                        ))}
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-sm">
                        <div className="text-gray-600">Net Delta:</div>
                        <div>{currentStrategy.twoLeg[0].hedge.delta.toFixed(2)}</div>
                        
                        <div className="text-gray-600">Net Gamma:</div>
                        <div>{currentStrategy.twoLeg[0].hedge.gamma.toFixed(2)}</div>
                        
                        <div className="text-gray-600">Net Vega:</div>
                        <div>{currentStrategy.twoLeg[0].hedge.vega.toFixed(2)}</div>
                        
                        <div className="text-gray-600">Net Theta:</div>
                        <div>{currentStrategy.twoLeg[0].hedge.theta.toFixed(2)}</div>
                        
                        <div className="text-gray-600">Total Cost:</div>
                        <div className="font-medium">{formatCurrency(currentStrategy.twoLeg[0].hedge.premium)}</div>
                      </div>
                    </div>
                  ) : (
                    <div className="text-gray-500 italic">No suitable hedge found</div>
                  )}
                </div>
              </div>
              
              {/* Current vs After Hedge */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                {/* Current portfolio */}
                <div className="p-4 bg-gray-50 rounded-lg">
                  <h4 className="font-medium text-gray-800 mb-3">Current Exposure</h4>
                  <div className="space-y-2">
                    <div className="flex justify-between">
                      <span className="text-sm">Delta:</span>
                      <span className="font-medium">{greekProfile?.delta.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm">Gamma:</span>
                      <span className="font-medium">{greekProfile?.gamma.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm">Vega:</span>
                      <span className="font-medium">{greekProfile?.vega.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm">Theta:</span>
                      <span className="font-medium">{greekProfile?.theta.toFixed(2)}</span>
                    </div>
                  </div>
                </div>
                
                {/* After hedge */}
                <div className="p-4 bg-blue-50 rounded-lg">
                  <h4 className="font-medium text-gray-800 mb-3">After Hedge</h4>
                  {portfolioAfterHedge?.singleLeg ? (
                    <div className="space-y-2">
                      <div className="flex justify-between">
                        <span className="text-sm">Delta:</span>
                        <span className="font-medium">{portfolioAfterHedge.singleLeg.delta.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm">Gamma:</span>
                        <span className="font-medium">{portfolioAfterHedge.singleLeg.gamma.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm">Vega:</span>
                        <span className="font-medium">{portfolioAfterHedge.singleLeg.vega.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-sm">Theta:</span>
                        <span className="font-medium">{portfolioAfterHedge.singleLeg.theta.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between pt-2 border-t">
                        <span className="text-sm font-medium">Cost:</span>
                        <span className="font-medium">{formatCurrency(portfolioAfterHedge.singleLeg.cost)}</span>
                      </div>
                    </div>
                  ) : (
                    <div className="text-gray-500 italic">No hedge applied</div>
                  )}
                </div>
                
                {/* Exposure reduction radar chart */}
                <div className="lg:row-span-2 lg:col-span-1">
                  <h4 className="font-medium text-gray-800 mb-3">Risk Reduction</h4>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <RadarChart cx="50%" cy="50%" outerRadius="80%" data={radarData}>
                        <PolarGrid />
                        <PolarAngleAxis dataKey="subject" />
                        <PolarRadiusAxis angle={30} domain={[0, 100]} />
                        <Radar
                          name="Current"
                          dataKey="current"
                          stroke="#8884d8"
                          fill="#8884d8"
                          fillOpacity={0.6}
                        />
                        <Radar
                          name="After Hedge"
                          dataKey="afterHedge"
                          stroke="#82ca9d"
                          fill="#82ca9d"
                          fillOpacity={0.6}
                        />
                        <Legend />
                        <Tooltip formatter={(value) => [`${value.toFixed(1)}%`, "Exposure"]} />
                      </RadarChart>
                    </ResponsiveContainer>
                  </div>
                  
                  {/* Risk reduction percentages */}
                  {portfolioAfterHedge?.singleLeg && (
                    <div className="grid grid-cols-2 gap-2 mt-4">
                      <div className="p-2 bg-green-50 rounded-lg text-center">
                        <div className="text-xs text-gray-600">Delta Reduction</div>
                        <div className="text-lg font-bold text-green-700">
                          {Math.max(0, portfolioAfterHedge.singleLeg.reduction.delta).toFixed(1)}%
                        </div>
                      </div>
                      <div className="p-2 bg-green-50 rounded-lg text-center">
                        <div className="text-xs text-gray-600">Gamma Reduction</div>
                        <div className="text-lg font-bold text-green-700">
                          {Math.max(0, portfolioAfterHedge.singleLeg.reduction.gamma).toFixed(1)}%
                        </div>
                      </div>
                      <div className="p-2 bg-green-50 rounded-lg text-center">
                        <div className="text-xs text-gray-600">Vega Reduction</div>
                        <div className="text-lg font-bold text-green-700">
                          {Math.max(0, portfolioAfterHedge.singleLeg.reduction.vega).toFixed(1)}%
                        </div>
                      </div>
                      <div className="p-2 bg-green-50 rounded-lg text-center">
                        <div className="text-xs text-gray-600">Theta Reduction</div>
                        <div className="text-lg font-bold text-green-700">
                          {Math.max(0, portfolioAfterHedge.singleLeg.reduction.theta).toFixed(1)}%
                        </div>
                      </div>
                    </div>
                  )}
                </div>
                
                {/* Alternative hedges table */}
                <div className="lg:col-span-2">
                  <h4 className="font-medium text-gray-800 mb-3">Alternative Hedges</h4>
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-gray-200">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Strategy</th>
                          <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Delta</th>
                          <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Gamma</th>
                          <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Vega</th>
                          <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Theta</th>
                          <th className="px-3 py-2 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Cost</th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {currentStrategy?.singleLeg?.slice(1, 4).map((strategy, index) => (
                          <tr key={index}>
                            <td className="px-3 py-2 whitespace-nowrap text-sm">{formatHedge(strategy.hedge)}</td>
                            <td className="px-3 py-2 whitespace-nowrap text-sm">{strategy.hedge.delta.toFixed(2)}</td>
                            <td className="px-3 py-2 whitespace-nowrap text-sm">{strategy.hedge.gamma.toFixed(2)}</td>
                            <td className="px-3 py-2 whitespace-nowrap text-sm">{strategy.hedge.vega.toFixed(2)}</td>
                            <td className="px-3 py-2 whitespace-nowrap text-sm">{strategy.hedge.theta.toFixed(2)}</td>
                            <td className="px-3 py-2 whitespace-nowrap text-sm font-medium">
                              {formatCurrency(strategy.hedge.premium * Math.abs(strategy.hedge.lots))}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default HedgingRecommendations;