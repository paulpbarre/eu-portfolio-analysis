import React, { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from './ui/card';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import {
  generateSyntheticPriceHistory,
  calculateCorrelationMatrix,
  formatCorrelationMatrix,
  calculateDiversificationMetrics,
  identifyCorrelationClusters,
  findHedgeCandidates
} from '../utils/correlationAnalysis';

const CrossProductCorrelation = ({ positions }) => {
  const [productNames, setProductNames] = useState([]);
  const [priceHistory, setPriceHistory] = useState({});
  const [correlationData, setCorrelationData] = useState({ correlations: [], products: [] });
  const [diversificationMetrics, setDiversificationMetrics] = useState(null);
  const [correlationClusters, setCorrelationClusters] = useState([]);
  const [hedgeCandidates, setHedgeCandidates] = useState([]);
  const [clusterThreshold, setClusterThreshold] = useState(0.7);
  const [showRealData, setShowRealData] = useState(false);
  const [selectedProducts, setSelectedProducts] = useState([]);
  
  // Extract product names from positions
  useEffect(() => {
    if (positions && positions.length > 0) {
      const uniqueProducts = Array.from(new Set(positions.map(pos => pos.product_name))).filter(Boolean);
      setProductNames(uniqueProducts);
      
      // Default select first 2 products for comparison
      if (uniqueProducts.length > 0 && selectedProducts.length === 0) {
        setSelectedProducts(uniqueProducts.slice(0, Math.min(2, uniqueProducts.length)));
      }
    }
  }, [positions]);
  
  // Generate synthetic price history when product names change
  useEffect(() => {
    if (productNames.length > 0) {
      const { priceHistory, correlations } = generateSyntheticPriceHistory(productNames);
      setPriceHistory(priceHistory);
      
      // Calculate correlation matrix
      setCorrelationData({
        correlations,
        products: productNames
      });
      
      // Calculate diversification metrics
      const metrics = calculateDiversificationMetrics(correlations);
      setDiversificationMetrics(metrics);
      
      // Identify correlation clusters
      const clusters = identifyCorrelationClusters(correlations, productNames, clusterThreshold);
      setCorrelationClusters(clusters);
      
      // Find hedge candidates
      const candidates = findHedgeCandidates(correlations, productNames, productNames);
      setHedgeCandidates(candidates);
    }
  }, [productNames, clusterThreshold]);
  
  // Format price history for chart
  const formatPriceHistoryForChart = (products = selectedProducts) => {
    if (!priceHistory || Object.keys(priceHistory).length === 0 || !products || products.length === 0) {
      return [];
    }
    
    // Get the price history for selected products
    const formattedData = [];
    const maxDays = 60; // Limit to 60 days for better visualization
    
    // Find the shortest price history
    const minLength = Math.min(...products.map(product => 
      priceHistory[product]?.prices?.length || 0
    ));
    
    if (minLength === 0) return [];
    
    // Use the most recent maxDays
    const startIdx = Math.max(0, minLength - maxDays);
    
    // Create formatted data for chart
    for (let i = startIdx; i < minLength; i++) {
      const dataPoint = {
        day: i - startIdx + 1,
      };
      
      products.forEach(product => {
        if (priceHistory[product] && priceHistory[product].prices[i] !== undefined) {
          dataPoint[product] = priceHistory[product].prices[i];
        }
      });
      
      formattedData.push(dataPoint);
    }
    
    return formattedData;
  };
  
  // Format correlation data for heatmap
  const formatCorrelationHeatmap = () => {
    if (!correlationData.correlations || !correlationData.products) {
      return [];
    }
    
    return formatCorrelationMatrix(correlationData.correlations, correlationData.products);
  };
  
  // Toggle product selection for comparison
  const toggleProductSelection = (product) => {
    setSelectedProducts(prev => {
      if (prev.includes(product)) {
        return prev.filter(p => p !== product);
      } else {
        return [...prev, product];
      }
    });
  };
  
  // Get color for correlation
  const getCorrelationColor = (value) => {
    if (value >= 0.7) return '#ef4444'; // High positive - red
    if (value >= 0.3) return '#f97316'; // Medium positive - orange
    if (value >= -0.3) return '#a1a1aa'; // Neutral - gray
    if (value >= -0.7) return '#22c55e'; // Medium negative - green
    return '#0ea5e9'; // High negative - blue
  };
  
  // Render correlation matrix visualization
  const renderCorrelationMatrix = () => {
    const matrix = correlationData.correlations;
    const products = correlationData.products;
    
    if (!matrix || !products || products.length === 0) {
      return <div className="text-gray-500 italic">No correlation data available</div>;
    }
    
    // Determine cell size based on number of products
    const cellSize = Math.max(20, Math.min(40, 300 / products.length));
    
    return (
      <div className="overflow-x-auto">
        <table className="min-w-full border-collapse">
          <thead>
            <tr>
              <th className="p-1"></th>
              {products.map((product, i) => (
                <th 
                  key={i} 
                  className="p-1 text-xs font-medium"
                  style={{ maxWidth: `${cellSize}px`, overflow: 'hidden', textOverflow: 'ellipsis' }}
                >
                  {product.length > 10 ? `${product.substring(0, 7)}...` : product}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {products.map((product, i) => (
              <tr key={i}>
                <td className="p-1 text-xs font-medium" style={{ maxWidth: `${cellSize * 2}px`, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {product.length > 15 ? `${product.substring(0, 12)}...` : product}
                </td>
                {products.map((_, j) => {
                  const correlation = matrix[i][j];
                  const color = getCorrelationColor(correlation);
                  
                  return (
                    <td 
                      key={j}
                      className="text-center text-xs font-medium text-white"
                      style={{ 
                        backgroundColor: color,
                        width: `${cellSize}px`,
                        height: `${cellSize}px`,
                      }}
                      title={`${product} × ${products[j]}: ${correlation.toFixed(2)}`}
                    >
                      {i === j ? '1.00' : correlation.toFixed(2)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };
  
  // Render price comparison chart
  const renderPriceChart = () => {
    const chartData = formatPriceHistoryForChart();
    
    if (chartData.length === 0 || selectedProducts.length === 0) {
      return (
        <div className="h-64 flex items-center justify-center bg-gray-100 rounded-lg">
          <p className="text-gray-600">Select at least one product for comparison</p>
        </div>
      );
    }
    
    // Generate a unique color for each product
    const getProductColor = (index) => {
      const colors = ['#3b82f6', '#ef4444', '#22c55e', '#f59e0b', '#8b5cf6', '#ec4899'];
      return colors[index % colors.length];
    };
    
    return (
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart
            data={chartData}
            margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
          >
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="day" label={{ value: 'Day', position: 'bottom' }} />
            <YAxis />
            <Tooltip />
            <Legend />
            {selectedProducts.map((product, i) => (
              <Line
                key={product}
                type="monotone"
                dataKey={product}
                stroke={getProductColor(i)}
                name={product}
                dot={false}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>
    );
  };
  
  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="flex justify-between items-center">
          <span>Cross-Product Correlation Analysis</span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Product selection */}
          <div>
            <h3 className="text-lg font-semibold mb-2">Products</h3>
            <div className="p-4 bg-gray-50 rounded-lg mb-4">
              <p className="text-sm text-gray-600 mb-2">
                Select products to compare price history and correlations.
              </p>
              <div className="max-h-48 overflow-y-auto">
                {productNames.map(product => (
                  <div key={product} className="flex items-center mb-1">
                    <input
                      type="checkbox"
                      id={`product-${product}`}
                      checked={selectedProducts.includes(product)}
                      onChange={() => toggleProductSelection(product)}
                      className="mr-2"
                    />
                    <label htmlFor={`product-${product}`} className="text-sm">
                      {product}
                    </label>
                  </div>
                ))}
              </div>
            </div>
            
            {/* Diversification metrics */}
            <h3 className="text-lg font-semibold mb-2">Portfolio Diversification</h3>
            <div className="p-4 bg-blue-50 rounded-lg mb-4">
              {diversificationMetrics ? (
                <div className="space-y-2">
                  <div className="flex justify-between">
                    <span className="text-sm text-gray-600">Diversification Level:</span>
                    <span className={`font-medium ${
                      diversificationMetrics.diversificationLevel === 'high' ? 'text-green-600' :
                      diversificationMetrics.diversificationLevel === 'medium' ? 'text-amber-600' :
                      'text-red-600'
                    }`}>
                      {diversificationMetrics.diversificationLevel.charAt(0).toUpperCase() + 
                      diversificationMetrics.diversificationLevel.slice(1)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-gray-600">Average Correlation:</span>
                    <span className="font-medium">
                      {diversificationMetrics.averageCorrelation.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-gray-600">Diversification Ratio:</span>
                    <span className="font-medium">
                      {diversificationMetrics.diversificationRatio.toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-sm text-gray-600">Effective Products:</span>
                    <span className="font-medium">
                      {diversificationMetrics.effectiveN.toFixed(1)} / {diversificationMetrics.numProducts}
                    </span>
                  </div>
                </div>
              ) : (
                <div className="text-gray-500 italic">No metrics available</div>
              )}
            </div>
            
            {/* Correlation clusters */}
            <h3 className="text-lg font-semibold mb-2">Correlation Clusters</h3>
            <div>
              <div className="flex justify-between items-center mb-2">
                <label className="text-sm text-gray-600">Cluster Threshold:</label>
                <span className="text-xs">{clusterThreshold.toFixed(2)}</span>
              </div>
              <input
                type="range"
                min="0.5"
                max="0.9"
                step="0.05"
                value={clusterThreshold}
                onChange={(e) => setClusterThreshold(parseFloat(e.target.value))}
                className="w-full mb-4"
              />
              
              <div className="space-y-2">
                {correlationClusters.length > 0 ? (
                  correlationClusters.map((cluster, i) => (
                    <div key={i} className="p-3 rounded-lg bg-amber-50 border border-amber-200">
                      <div className="text-sm font-medium mb-1">Cluster {i + 1}</div>
                      <div className="text-xs text-gray-600">
                        {cluster.join(', ')}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-gray-500 italic">No highly correlated clusters found</div>
                )}
              </div>
            </div>
          </div>
          
          {/* Price history comparison */}
          <div className="lg:col-span-2">
            <h3 className="text-lg font-semibold mb-2">Price History Comparison</h3>
            {renderPriceChart()}
            
            {/* Correlation matrix */}
            <h3 className="text-lg font-semibold mt-6 mb-2">Correlation Matrix</h3>
            {renderCorrelationMatrix()}
            
            {/* Correlation legend */}
            <div className="flex justify-center mt-2 space-x-4">
              <div className="flex items-center">
                <span className="inline-block w-3 h-3 mr-1" style={{ backgroundColor: '#ef4444' }}></span>
                <span className="text-xs">High +</span>
              </div>
              <div className="flex items-center">
                <span className="inline-block w-3 h-3 mr-1" style={{ backgroundColor: '#f97316' }}></span>
                <span className="text-xs">Medium +</span>
              </div>
              <div className="flex items-center">
                <span className="inline-block w-3 h-3 mr-1" style={{ backgroundColor: '#a1a1aa' }}></span>
                <span className="text-xs">Low</span>
              </div>
              <div className="flex items-center">
                <span className="inline-block w-3 h-3 mr-1" style={{ backgroundColor: '#22c55e' }}></span>
                <span className="text-xs">Medium −</span>
              </div>
              <div className="flex items-center">
                <span className="inline-block w-3 h-3 mr-1" style={{ backgroundColor: '#0ea5e9' }}></span>
                <span className="text-xs">High −</span>
              </div>
            </div>
            
            {/* Hedge recommendations */}
            <h3 className="text-lg font-semibold mt-6 mb-2">Hedge Recommendations</h3>
            <div className="space-y-2">
              {hedgeCandidates.length > 0 ? (
                hedgeCandidates.map((candidate, i) => (
                  <div key={i} className="p-3 rounded-lg bg-green-50 border border-green-200">
                    <div className="flex justify-between items-center">
                      <div>
                        <span className="font-medium">{candidate.product}</span>
                        <span className="mx-2 text-gray-400">×</span>
                        <span className="font-medium">{candidate.hedge}</span>
                      </div>
                      <div className="text-sm text-green-700">
                        {candidate.correlation.toFixed(2)} correlation
                      </div>
                    </div>
                    <div className="text-xs text-gray-600 mt-1">
                      Potential risk reduction: {candidate.potentialReduction.toFixed(1)}%
                    </div>
                  </div>
                ))
              ) : (
                <div className="text-gray-500 italic">No effective hedge candidates found</div>
              )}
            </div>
            
            {/* Disclaimer */}
            <div className="mt-6 p-4 bg-gray-50 rounded-lg">
              <h4 className="text-sm font-medium text-gray-700 mb-1">Note on Data</h4>
              <p className="text-xs text-gray-600">
                This analysis uses synthetic price data and correlations to demonstrate the correlation analysis capabilities.
                In a production environment, this would use real historical price data from your data sources.
              </p>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default CrossProductCorrelation;