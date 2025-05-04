import React, { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from './ui/card';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ScatterChart, Scatter } from 'recharts';
import { 
  forecastVolatility, 
  detectVolatilityRegime, 
  generateSyntheticVolHistory, 
  patternBasedVolatilityForecast,
  generateVolatilityRecommendations, 
  detectVolatilitySeasonality
} from '../utils/mlForecasting';

const VolatilityForecastPanel = ({ greekProfile, selectedProduct }) => {
  const [volHistory, setVolHistory] = useState([]);
  const [forecast, setForecast] = useState({ forecast: [], similarPatterns: [], confidence: 0 });
  const [regime, setRegime] = useState({ regime: 'unknown', percentile: 50, value: 0 });
  const [recommendationsList, setRecommendationsList] = useState([]);
  const [seasonality, setSeasonality] = useState(null);
  const [forecastDays, setForecastDays] = useState(30);
  const [volSource, setVolSource] = useState('synthetic'); // 'synthetic', 'historical', 'custom'
  const [customVol, setCustomVol] = useState(''); 
  const [predictionMethod, setPredictionMethod] = useState('pattern'); // 'pattern', 'garch'
  
  // Load or generate volatility history when product changes
  useEffect(() => {
    // For demonstration, generate synthetic data
    // In a real implementation, this would load actual historical data
    if (selectedProduct) {
      // Generate synthetic data with randomized parameters based on product name
      // This creates slightly different patterns for different products
      const hash = hashString(selectedProduct);
      const baseVol = 0.15 + (hash % 15) / 100; // Base volatility between 15% and 30%
      const history = generateSyntheticVolHistory(252, baseVol);
      setVolHistory(history);
    }
  }, [selectedProduct, volSource]);
  
  // Simple string hash function
  const hashString = (str) => {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      hash = ((hash << 5) - hash) + str.charCodeAt(i);
      hash = hash & hash; // Convert to 32bit integer
    }
    return Math.abs(hash);
  };
  
  // Handle custom volatility input
  const handleCustomVolChange = (e) => {
    setCustomVol(e.target.value);
  };
  
  const submitCustomVol = () => {
    try {
      // Parse the custom volatility data
      const lines = customVol.trim().split(/[\n,]+/);
      const values = lines.map(line => parseFloat(line.trim()) / 100); // Assuming percentages
      
      if (values.length > 0 && !isNaN(values[0])) {
        setVolHistory(values);
        setVolSource('custom');
      }
    } catch (error) {
      console.error("Error parsing custom volatility data:", error);
    }
  };
  
  // Update forecast when volatility history changes
  useEffect(() => {
    if (volHistory.length > 0) {
      // Detect current regime
      const regimeInfo = detectVolatilityRegime(volHistory);
      setRegime(regimeInfo);
      
      // Generate forecast
      if (predictionMethod === 'pattern') {
        const patternForecast = patternBasedVolatilityForecast(volHistory, 20, forecastDays);
        setForecast(patternForecast);
      } else {
        const garchForecast = forecastVolatility(volHistory, forecastDays);
        setForecast({
          forecast: garchForecast,
          similarPatterns: [],
          confidence: 75
        });
      }
      
      // Detect seasonality
      const seasonalityInfo = detectVolatilitySeasonality(volHistory);
      setSeasonality(seasonalityInfo);
    }
  }, [volHistory, forecastDays, predictionMethod]);
  
  // Generate recommendations when forecast or greek profile changes
  useEffect(() => {
    if (forecast.forecast.length > 0 && greekProfile) {
      const recommendations = generateVolatilityRecommendations(forecast.forecast, greekProfile);
      setRecommendationsList(recommendations);
    }
  }, [forecast, greekProfile]);
  
  // Prepare data for charts
  const prepareChartData = () => {
    // Historical + forecasted data for main chart
    const mainChartData = [];
    
    // Add historical data
    volHistory.slice(-90).forEach((vol, index) => {
      mainChartData.push({
        day: -volHistory.slice(-90).length + index,
        volatility: vol * 100, // Convert to percentage
        type: 'historical'
      });
    });
    
    // Add forecast
    forecast.forecast.forEach((vol, index) => {
      mainChartData.push({
        day: index,
        volatility: vol * 100,
        type: 'forecast'
      });
    });
    
    // Similar patterns data
    const patternData = [];
    forecast.similarPatterns.forEach((pattern, patternIndex) => {
      // Only take the best 3 patterns max
      if (patternIndex > 2) return;
      
      const offset = -pattern.pattern.length;
      
      // Historical part of pattern
      pattern.pattern.forEach((vol, index) => {
        patternData.push({
          day: offset + index,
          [`pattern${patternIndex + 1}`]: vol * 100,
          type: 'pattern'
        });
      });
      
      // Forecast part of pattern
      pattern.subsequentPattern.forEach((vol, index) => {
        patternData.push({
          day: index,
          [`pattern${patternIndex + 1}`]: vol * 100,
          type: 'pattern'
        });
      });
    });
    
    return {
      mainChartData,
      patternData
    };
  };
  
  // Prepare data for regime chart
  const prepareRegimeData = () => {
    if (!regime || regime.regime === 'unknown') {
      return [];
    }
    
    return [
      { name: 'Low', value: regime.lowThreshold * 100, current: regime.regime === 'low' ? regime.value * 100 : null },
      { name: 'Medium', value: (regime.highThreshold - regime.lowThreshold) * 100, current: regime.regime === 'medium' ? regime.value * 100 : null },
      { name: 'High', value: (regime.historicalMax - regime.highThreshold) * 100, current: regime.regime === 'high' ? regime.value * 100 : null }
    ];
  };
  
  // Prepare seasonality data for chart
  const prepareSeasonalityData = () => {
    if (!seasonality || !seasonality.monthlyEffect) {
      return [];
    }
    
    return Object.entries(seasonality.monthlyEffect).map(([month, data]) => ({
      month: month.substring(0, 3), // First 3 letters of month name
      effect: data.relativeEffect,
      significant: data.significant
    }));
  };
  
  const { mainChartData, patternData } = prepareChartData();
  const regimeData = prepareRegimeData();
  const seasonalityData = prepareSeasonalityData();
  
  // Color based on recommendation type
  const getRecommendationColor = (type) => {
    switch (type) {
      case 'warning': return '#ef4444';
      case 'positive': return '#22c55e';
      case 'opportunity': return '#3b82f6';
      case 'neutral': return '#a1a1aa';
      default: return '#a1a1aa';
    }
  };
  
  const formatVolatility = (value) => `${value.toFixed(1)}%`;
  
  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="flex justify-between items-center">
          <span>ML-Powered Volatility Forecasting</span>
          <div className="flex space-x-2">
            <select
              value={predictionMethod}
              onChange={(e) => setPredictionMethod(e.target.value)}
              className="px-3 py-1 border rounded text-sm"
            >
              <option value="pattern">Pattern Recognition</option>
              <option value="garch">GARCH Model</option>
            </select>
            <select
              value={forecastDays}
              onChange={(e) => setForecastDays(Number(e.target.value))}
              className="px-3 py-1 border rounded text-sm"
            >
              <option value={7}>7 Days</option>
              <option value={14}>14 Days</option>
              <option value={30}>30 Days</option>
              <option value={60}>60 Days</option>
            </select>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Main forecast chart */}
          <div className="lg:col-span-2">
            <h3 className="text-lg font-semibold mb-2">Volatility Forecast</h3>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={mainChartData}
                  margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="day" label={{ value: 'Days (Relative to Today)', position: 'bottom' }} />
                  <YAxis 
                    label={{ value: 'Volatility (%)', angle: -90, position: 'insideLeft' }}
                    domain={['auto', 'auto']}
                    tickFormatter={formatVolatility}
                  />
                  <Tooltip 
                    formatter={(value) => [`${value.toFixed(2)}%`, "Volatility"]}
                    labelFormatter={(value) => `Day ${value} ${value < 0 ? '(Historical)' : '(Forecast)'}` }
                  />
                  <Legend />
                  <Line 
                    type="monotone" 
                    dataKey="volatility" 
                    stroke="#8884d8" 
                    name="Historical Volatility" 
                    strokeWidth={2} 
                    dot={(props) => props.payload.type === 'historical' ? <circle {...props} /> : false}
                  />
                  <Line 
                    type="monotone" 
                    dataKey="volatility" 
                    stroke="#82ca9d" 
                    name="Forecasted Volatility" 
                    strokeWidth={2} 
                    strokeDasharray="5 5"
                    dot={(props) => props.payload.type === 'forecast' && (props.payload.day === 0 || props.payload.day === forecast.forecast.length - 1) ? <circle {...props} /> : false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="flex justify-end mt-2">
              <div className="text-sm text-gray-500">
                <span className="font-medium">Forecast Confidence:</span> {forecast.confidence.toFixed(0)}%
              </div>
            </div>
          </div>
          
          {/* Recommendations panel */}
          <div>
            <h3 className="text-lg font-semibold mb-2">AI Recommendations</h3>
            <div className="space-y-3">
              {recommendationsList.length > 0 ? (
                recommendationsList.map((rec, index) => (
                  <div 
                    key={index}
                    className="p-3 rounded-lg border-l-4"
                    style={{ borderLeftColor: getRecommendationColor(rec.type) }}
                  >
                    <div className="font-medium">{rec.message}</div>
                    <div className="text-sm text-gray-500 mt-1">{rec.reason}</div>
                  </div>
                ))
              ) : (
                <div className="text-gray-500 italic">No recommendations available</div>
              )}
            </div>
            
            {/* Volatility regime indicator */}
            <div className="mt-6">
              <h3 className="text-lg font-semibold mb-2">Current Volatility Regime</h3>
              <div className="p-3 rounded-lg bg-gray-50">
                <div className="flex justify-between">
                  <span className="text-sm text-gray-600">Current Regime:</span>
                  <span className="font-medium capitalize">{regime.regime}</span>
                </div>
                <div className="flex justify-between mt-1">
                  <span className="text-sm text-gray-600">Volatility Level:</span>
                  <span className="font-medium">
                    {(regime.value * 100).toFixed(1)}% ({regime.percentile.toFixed(0)}th percentile)
                  </span>
                </div>
              </div>
              
              <div className="h-20 mt-3">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={regimeData}
                    layout="vertical"
                    margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis 
                      type="number" 
                      tick={false} 
                      label={{ value: 'Volatility (%)', position: 'bottom' }}
                    />
                    <YAxis dataKey="name" type="category" />
                    <Tooltip formatter={(value) => [`${value.toFixed(1)}%`, "Range"]} />
                    <Bar 
                      dataKey="value" 
                      fill="#8884d8" 
                      name="Volatility Range" 
                      background={{ fill: '#eee' }}
                    />
                    <Bar 
                      dataKey="current" 
                      fill="#ff0000" 
                      name="Current Level" 
                      radius={[10, 10, 10, 10]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
          
          {/* Pattern Analysis (when using pattern-based forecasting) */}
          {predictionMethod === 'pattern' && (
            <div className="lg:col-span-2">
              <h3 className="text-lg font-semibold mb-2">Similar Historical Patterns</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={patternData}
                    margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="day" label={{ value: 'Days (Relative to Today)', position: 'bottom' }} />
                    <YAxis 
                      label={{ value: 'Volatility (%)', angle: -90, position: 'insideLeft' }}
                      tickFormatter={formatVolatility}
                    />
                    <Tooltip 
                      formatter={(value) => [`${value.toFixed(2)}%`, "Volatility"]}
                      labelFormatter={(value) => `Day ${value} ${value < 0 ? '(Historical)' : '(Forecast)'}` }
                    />
                    <Legend />
                    {forecast.similarPatterns.map((pattern, index) => (
                      index < 3 && (
                        <Line 
                          key={index}
                          type="monotone" 
                          dataKey={`pattern${index + 1}`} 
                          stroke={['#ff7300', '#387908', '#9467bd'][index]} 
                          name={`Similar Pattern ${index + 1}`} 
                          strokeWidth={1.5}
                          strokeOpacity={0.8}
                          dot={false}
                        />
                      )
                    ))}
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="text-sm text-gray-500 mt-2">
                {forecast.similarPatterns.length === 0 ? 
                  "No similar patterns found in historical data." :
                  `Found ${forecast.similarPatterns.length} similar historical pattern(s). The forecast is based on how volatility evolved after these similar patterns occurred in the past.`
                }
              </div>
            </div>
          )}
          
          {/* Seasonality Analysis */}
          <div className="lg:col-span-1">
            <h3 className="text-lg font-semibold mb-2">Volatility Seasonality</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={seasonalityData}
                  margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                >
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" />
                  <YAxis 
                    label={{ value: 'Relative Effect (%)', angle: -90, position: 'insideLeft' }}
                    tickFormatter={(value) => `${value.toFixed(0)}%`}
                  />
                  <Tooltip 
                    formatter={(value) => [`${value.toFixed(1)}%`, "Effect"]}
                  />
                  <Legend />
                  <Bar 
                    dataKey="effect" 
                    name="Monthly Vol Effect" 
                    fill={(entry) => entry.significant ? "#8884d8" : "#d1c4e9"}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="text-sm text-gray-500 mt-2">
              {seasonality?.message || "Seasonality analysis not available."}
            </div>
          </div>
          
          {/* Custom Data Input */}
          <div className="lg:col-span-3">
            <details className="mt-2">
              <summary className="text-sm font-medium cursor-pointer mb-2">
                Advanced Options
              </summary>
              <div className="p-4 bg-gray-50 rounded-lg">
                <h4 className="text-sm font-medium mb-2">Custom Volatility Data</h4>
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  <div className="lg:col-span-2">
                    <textarea
                      className="w-full p-2 border rounded-md"
                      rows={3}
                      placeholder="Enter comma-separated or line-delimited volatility values (as percentages)"
                      value={customVol}
                      onChange={handleCustomVolChange}
                    />
                  </div>
                  <div>
                    <button
                      onClick={submitCustomVol}
                      className="w-full py-2 px-4 bg-blue-600 text-white rounded-md hover:bg-blue-700"
                    >
                      Apply Custom Data
                    </button>
                    <button
                      onClick={() => setVolSource('synthetic')}
                      className="w-full mt-2 py-2 px-4 bg-gray-200 text-gray-800 rounded-md hover:bg-gray-300"
                    >
                      Reset to Synthetic Data
                    </button>
                  </div>
                </div>
                <div className="text-xs text-gray-500 mt-2">
                  Note: Enter volatility values as percentages (e.g., 20 for 20%). 
                  The forecasting model uses the most recent 252 data points.
                </div>
              </div>
            </details>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default VolatilityForecastPanel;