import React, { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from './ui/card';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { calculatePortfolioRiskMetrics, simulateReturnsFromGreeks } from '../utils/riskMetrics';

const AdvancedRiskPanel = ({ greekProfile, positions }) => {
  const [riskMetrics, setRiskMetrics] = useState(null);
  const [simulatedReturns, setSimulatedReturns] = useState([]);
  const [confidenceLevel, setConfidenceLevel] = useState(95);
  const [portfolioValue, setPortfolioValue] = useState(1000000); // Default $1M portfolio
  
  // Calculate estimated portfolio value from positions if not provided
  useEffect(() => {
    if (positions && positions.length > 0) {
      const estimatedValue = positions.reduce((sum, pos) => {
        return sum + Math.abs(pos.current_premium * pos.active_lots || 0);
      }, 0);
      
      if (estimatedValue > 0) {
        setPortfolioValue(estimatedValue);
      }
    }
  }, [positions]);
  
  // Calculate risk metrics when greek profile or portfolio value changes
  useEffect(() => {
    if (greekProfile && positions) {
      // Get simulated returns
      const returns = simulateReturnsFromGreeks(greekProfile, 1000);
      setSimulatedReturns(returns);
      
      // Calculate risk metrics
      const metrics = calculatePortfolioRiskMetrics(
        greekProfile, 
        positions, 
        portfolioValue
      );
      
      setRiskMetrics(metrics);
    }
  }, [greekProfile, positions, portfolioValue, confidenceLevel]);
  
  // Format dollar values with appropriate suffixes
  const formatCurrency = (value) => {
    if (value >= 1000000) {
      return `$${(value / 1000000).toFixed(2)}M`;
    } else if (value >= 1000) {
      return `$${(value / 1000).toFixed(2)}K`;
    }
    return `$${value.toFixed(2)}`;
  };
  
  // Prepare data for return distribution chart
  const getReturnDistributionData = () => {
    if (!simulatedReturns || simulatedReturns.length === 0) {
      return [];
    }
    
    // Convert returns to percentages and bin them
    const percentReturns = simulatedReturns.map(r => r * 100);
    
    // Create bins from min to max value
    const min = Math.floor(Math.min(...percentReturns));
    const max = Math.ceil(Math.max(...percentReturns));
    
    // Create bins 0.5% wide
    const bins = {};
    
    for (let i = min; i <= max; i += 0.5) {
      bins[i.toFixed(1)] = 0;
    }
    
    // Count occurrences in each bin
    percentReturns.forEach(ret => {
      const binKey = (Math.floor(ret * 2) / 2).toFixed(1);
      if (bins[binKey] !== undefined) {
        bins[binKey]++;
      }
    });
    
    // Convert to array for chart
    return Object.entries(bins).map(([returnBin, count]) => ({
      return: returnBin,
      count,
      pct: (count / simulatedReturns.length) * 100
    }));
  };
  
  // Generate colors for distribution bins
  const getBinColor = (binReturn) => {
    const returnValue = parseFloat(binReturn);
    if (returnValue < -2) return "#ef4444"; // Red
    if (returnValue < 0) return "#f97316"; // Orange
    if (returnValue < 2) return "#22c55e"; // Green
    return "#16a34a"; // Dark green
  };
  
  // Make product exposure data for pie chart
  const getProductExposureData = () => {
    if (!positions || positions.length === 0) {
      return [];
    }
    
    const exposureByProduct = {};
    
    positions.forEach(pos => {
      const product = pos.product_name;
      if (!exposureByProduct[product]) {
        exposureByProduct[product] = 0;
      }
      
      // Use absolute notional to represent size
      exposureByProduct[product] += Math.abs(pos.Notional || 0);
    });
    
    // Convert to array and sort by exposure
    return Object.entries(exposureByProduct)
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  };
  
  // Colors for pie chart
  const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8'];
  
  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="flex justify-between items-center">
          <span>Advanced Risk Analytics</span>
          <div className="flex items-center space-x-3">
            <div className="text-sm">
              <label htmlFor="portfolio-value" className="mr-2">Portfolio Value:</label>
              <input
                id="portfolio-value"
                type="number"
                value={portfolioValue}
                onChange={(e) => setPortfolioValue(Number(e.target.value))}
                className="w-32 px-2 py-1 border rounded"
              />
            </div>
            <div className="text-sm">
              <label htmlFor="confidence" className="mr-2">Confidence:</label>
              <select 
                id="confidence"
                value={confidenceLevel}
                onChange={(e) => setConfidenceLevel(Number(e.target.value))}
                className="px-2 py-1 border rounded"
              >
                <option value={90}>90%</option>
                <option value={95}>95%</option>
                <option value={99}>99%</option>
              </select>
            </div>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Key Risk Indicators */}
          <div>
            <h3 className="text-lg font-semibold mb-4">Key Risk Indicators</h3>
            <div className="grid grid-cols-2 gap-4">
              <div className="p-4 bg-blue-50 rounded-lg">
                <div className="text-sm text-gray-600">Value at Risk ({confidenceLevel}%)</div>
                <div className="text-xl font-bold">
                  {riskMetrics?.var ? formatCurrency(riskMetrics.var.value) : 'N/A'}
                </div>
                <div className="text-xs text-gray-500">
                  {riskMetrics?.var ? `${riskMetrics.var.percent.toFixed(2)}% of portfolio` : ''}
                </div>
              </div>
              
              <div className="p-4 bg-red-50 rounded-lg">
                <div className="text-sm text-gray-600">Expected Shortfall</div>
                <div className="text-xl font-bold">
                  {riskMetrics?.expectedShortfall ? formatCurrency(riskMetrics.expectedShortfall.value) : 'N/A'}
                </div>
                <div className="text-xs text-gray-500">
                  {riskMetrics?.expectedShortfall ? `${riskMetrics.expectedShortfall.percent.toFixed(2)}% of portfolio` : ''}
                </div>
              </div>
              
              <div className="p-4 bg-amber-50 rounded-lg">
                <div className="text-sm text-gray-600">Leverage Ratio</div>
                <div className="text-xl font-bold">
                  {riskMetrics?.leverage ? riskMetrics.leverage.toFixed(2) + 'x' : 'N/A'}
                </div>
                <div className="text-xs text-gray-500">
                  {riskMetrics?.notionalExposure ? `Notional: ${formatCurrency(riskMetrics.notionalExposure)}` : ''}
                </div>
              </div>
              
              <div className="p-4 bg-green-50 rounded-lg">
                <div className="text-sm text-gray-600">Concentration Risk</div>
                <div className="text-xl font-bold">
                  {riskMetrics?.concentrationRisk || 'N/A'}
                </div>
                <div className="text-xs text-gray-500">
                  {riskMetrics?.concentrationHHI ? `HHI: ${riskMetrics.concentrationHHI.toFixed(2)}` : ''}
                </div>
              </div>
              
              <div className="p-4 bg-purple-50 rounded-lg">
                <div className="text-sm text-gray-600">Vega/Theta Ratio</div>
                <div className="text-xl font-bold">
                  {riskMetrics?.vegaThetaRatio ? riskMetrics.vegaThetaRatio.toFixed(2) : 'N/A'}
                </div>
              </div>
              
              <div className="p-4 bg-indigo-50 rounded-lg">
                <div className="text-sm text-gray-600">Gamma/Delta Ratio</div>
                <div className="text-xl font-bold">
                  {riskMetrics?.gammaByDelta ? riskMetrics.gammaByDelta.toFixed(4) : 'N/A'}
                </div>
              </div>
            </div>
            
            {/* Product exposure pie chart */}
            <div className="mt-8">
              <h3 className="text-lg font-semibold mb-4">Product Exposure</h3>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      dataKey="value"
                      data={getProductExposureData()}
                      cx="50%"
                      cy="50%"
                      outerRadius={100}
                      fill="#8884d8"
                      label={({ name, percent }) => `${name} (${(percent * 100).toFixed(0)}%)`}
                    >
                      {getProductExposureData().map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value) => formatCurrency(value)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
          
          {/* Return Distribution */}
          <div>
            <h3 className="text-lg font-semibold mb-4">Return Distribution (1-Day Simulation)</h3>
            <div className="h-96">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={getReturnDistributionData()}
                  margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis 
                    dataKey="return" 
                    label={{ value: 'Return (%)', position: 'bottom' }}
                    tickFormatter={(value) => parseFloat(value).toFixed(1)}
                  />
                  <YAxis
                    yAxisId="left"
                    orientation="left"
                    label={{ value: 'Frequency', angle: -90, position: 'insideLeft' }}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    label={{ value: 'Probability (%)', angle: 90, position: 'insideRight' }}
                  />
                  <Tooltip 
                    formatter={(value, name) => [
                      name === 'count' ? value : `${value.toFixed(2)}%`,
                      name === 'count' ? 'Occurrences' : 'Probability'
                    ]}
                    labelFormatter={(label) => `Return: ${label}%`}
                  />
                  <Legend />
                  <Bar 
                    dataKey="count" 
                    name="Frequency" 
                    yAxisId="left"
                    fill={(entry) => getBinColor(entry.return)}
                  />
                  <Line
                    type="monotone"
                    dataKey="pct"
                    name="Probability"
                    yAxisId="right"
                    stroke="#8884d8"
                    dot={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
            
            {/* VaR explanation */}
            <div className="mt-4 p-4 bg-gray-50 rounded-lg">
              <h4 className="text-md font-semibold mb-2">Risk Interpretation</h4>
              <p className="text-sm text-gray-700">
                {riskMetrics?.var?.message || 'Insufficient data for VaR calculation.'}
              </p>
              <p className="text-sm text-gray-700 mt-2">
                {riskMetrics?.expectedShortfall?.message || ''}
              </p>
              <p className="text-sm text-gray-700 mt-2">
                {riskMetrics?.concentrationHHI > 0.25 ? 
                  'Warning: Portfolio has high concentration risk. Consider diversifying across products.' : 
                  riskMetrics?.concentrationHHI > 0.15 ?
                  'Moderate concentration risk. Portfolio has some diversification.' :
                  'Good diversification across products.'}
              </p>
              {riskMetrics?.vegaThetaRatio > 10 && (
                <p className="text-sm text-gray-700 mt-2">
                  Warning: High Vega/Theta ratio indicates significant exposure to volatility changes relative to time decay.
                </p>
              )}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default AdvancedRiskPanel;