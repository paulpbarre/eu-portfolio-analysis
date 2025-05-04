import React, { useState, useEffect, useRef } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from './ui/card';
import { 
  generateVolatilitySurface, 
  extractVolatilitySurface, 
  interpolateVolatilitySurface, 
  prepareSurfaceData,
  calculateSurfaceMetrics
} from '../utils/volSurface';

// Import the Plot and Plotly from our shim
import { Plot, Plotly } from '../utils/plotlyShim.jsx';

const VolatilitySurface3D = ({ positions, selectedProduct }) => {
  const [surfaceData, setSurfaceData] = useState([]);
  const [metrics, setMetrics] = useState({});
  const [viewMode, setViewMode] = useState('3d'); // '3d', 'skew', 'term'
  const [spotPrice, setSpotPrice] = useState(100);
  const [surfaceConfig, setSurfaceConfig] = useState({
    atmVol: 0.2,
    skew: -0.2,
    term: 0.3,
    useRealData: true
  });
  
  const plotlyContainerRef = useRef(null);
  
  // Update the Plotly container when the component mounts
  useEffect(() => {
    if (!Plot || !Plotly) {
      // If Plotly is not available, display a message
      if (plotlyContainerRef.current) {
        plotlyContainerRef.current.innerHTML = `
          <div class="p-8 text-center">
            <p class="text-lg font-medium mb-4">3D Volatility Surface Visualization</p>
            <p class="mb-4">Using 2D fallback visualizations. For 3D visualization, reinstall:</p>
            <div class="bg-gray-100 p-3 rounded-md inline-block text-left">
              <code>npm install --save react-plotly.js plotly.js</code>
            </div>
            <p class="mt-4 text-gray-600">The fallback 2D visualizations below still provide the key insights about the volatility surface.</p>
          </div>
        `;
      }
      console.warn("Plotly not available, using fallback visualization.");
    }
  }, []);
  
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
  
  // Generate volatility surface data when inputs change
  useEffect(() => {
    if (surfaceConfig.useRealData && positions && positions.length > 0) {
      // Extract real volatility surface from positions
      const extractedSurface = extractVolatilitySurface(positions);
      
      // Interpolate to create a complete surface
      const fullSurface = interpolateVolatilitySurface(extractedSurface, spotPrice);
      
      // Calculate metrics
      const surfaceMetrics = calculateSurfaceMetrics(fullSurface);
      setMetrics(surfaceMetrics);
      
      // Prepare 3D data
      const plotData = prepareSurfaceData(fullSurface);
      setSurfaceData(plotData);
    } else {
      // Generate synthetic surface
      const synthSurface = generateVolatilitySurface(
        null, 
        null, 
        spotPrice, 
        surfaceConfig.atmVol, 
        surfaceConfig.skew, 
        surfaceConfig.term
      );
      
      // Calculate metrics
      const surfaceMetrics = calculateSurfaceMetrics(synthSurface);
      setMetrics(surfaceMetrics);
      
      // Prepare 3D data
      const plotData = prepareSurfaceData(synthSurface);
      setSurfaceData(plotData);
    }
  }, [positions, selectedProduct, surfaceConfig, spotPrice]);
  
  // Handle configuration change
  const handleConfigChange = (e) => {
    const { name, value, type, checked } = e.target;
    setSurfaceConfig(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : parseFloat(value)
    }));
  };
  
  // Custom 3D Surface rendering with Canvas
  const render3DSurface = () => {
    // Prepare data for 3D surface
    const strikes = [...new Set(surfaceData.map(p => p.x))].sort((a, b) => a - b);
    const expiries = [...new Set(surfaceData.map(p => p.y))].sort((a, b) => a - b);
    
    // Create a z-grid from our data points
    const createZGrid = () => {
      const grid = Array(expiries.length).fill(0).map(() => Array(strikes.length).fill(0));
      
      // Map each data point to its position in the grid
      surfaceData.forEach(point => {
        const xIndex = strikes.indexOf(point.x);
        const yIndex = expiries.indexOf(point.y);
        
        if (xIndex >= 0 && yIndex >= 0) {
          grid[yIndex][xIndex] = point.z;
        }
      });
      
      return grid;
    };
    
    // Prepare the data for our custom 3D plot
    const data = [{
      type: 'surface',
      x: strikes,
      y: expiries, 
      z: createZGrid(),
      colorscale: 'Viridis'
    }];
    
    const layout = {
      title: 'Implied Volatility Surface',
      scene: {
        xaxis: { title: 'Strike' },
        yaxis: { title: 'Days to Expiry' },
        zaxis: { title: 'Implied Vol (%)' }
      }
    };
    
    // Use our Plot component which will render either with Plotly or with our fallback
    return (
      <div className="h-96">
        <Plot
          data={data}
          layout={layout}
          useResizeHandler={true}
          style={{ width: '100%', height: '100%' }}
        />
      </div>
    );
  };
  
  // Render plot based on current mode
  const renderPlotlyPlot = () => {    
    // Render based on view mode
    if (viewMode === '3d') {
      return render3DSurface();
    } else if (viewMode === 'skew') {
      // For skew/smile view, we'll render a custom chart using SVG
      // Find data for a representative expiry
      const expiryDays = 90; // Choose representative expiry
      const closestExpiry = surfaceData
        .map(p => p.y)
        .reduce((prev, curr) => 
          Math.abs(curr - expiryDays) < Math.abs(prev - expiryDays) ? curr : prev
        );
      
      const skewData = surfaceData.filter(p => p.y === closestExpiry);
      
      if (skewData.length === 0) {
        return (
          <div className="h-80 flex items-center justify-center bg-gray-100 rounded-lg">
            <p className="text-gray-600">No data available for skew view</p>
          </div>
        );
      }
      
      // Sort by strike
      skewData.sort((a, b) => a.x - b.x);
      
      // Find min/max for scaling
      const minVol = Math.min(...skewData.map(p => p.z));
      const maxVol = Math.max(...skewData.map(p => p.z));
      const range = maxVol - minVol;
      
      // Render SVG chart
      return (
        <div className="h-80 bg-white">
          <h3 className="text-center mb-2 font-medium">Volatility Smile/Skew ({closestExpiry}-day Expiry)</h3>
          <svg width="100%" height="90%" viewBox="0 0 800 400" preserveAspectRatio="none">
            {/* X and Y axes */}
            <line x1="50" y1="350" x2="750" y2="350" stroke="black" />
            <line x1="50" y1="50" x2="50" y2="350" stroke="black" />
            
            {/* X axis labels (strikes) */}
            {skewData.map((point, i) => (
              <text
                key={i}
                x={50 + (i / (skewData.length - 1)) * 700}
                y="370"
                textAnchor="middle"
                fontSize="12"
              >
                {point.x}
              </text>
            ))}
            
            {/* Y axis labels (volatility) */}
            {[minVol, (minVol + maxVol) / 2, maxVol].map((vol, i) => (
              <text
                key={i}
                x="40"
                y={350 - (i * 150)}
                textAnchor="end"
                fontSize="12"
              >
                {vol.toFixed(1)}%
              </text>
            ))}
            
            {/* Axis titles */}
            <text x="400" y="390" textAnchor="middle" fontSize="14">Strike Price</text>
            <text x="15" y="200" textAnchor="middle" fontSize="14" transform="rotate(-90 15,200)">Implied Vol (%)</text>
            
            {/* Draw the volatility smile */}
            {skewData.length > 1 && (
              <path
                d={skewData.map((point, i) => {
                  const x = 50 + (i / (skewData.length - 1)) * 700;
                  const y = 350 - ((point.z - minVol) / range) * 300;
                  return i === 0 ? `M ${x} ${y}` : `L ${x} ${y}`;
                }).join(' ')}
                fill="none"
                stroke="#8b5cf6"
                strokeWidth="2"
              />
            )}
            
            {/* Plot points */}
            {skewData.map((point, i) => (
              <circle
                key={i}
                cx={50 + (i / (skewData.length - 1)) * 700}
                cy={350 - ((point.z - minVol) / range) * 300}
                r="4"
                fill="#8b5cf6"
              />
            ))}
          </svg>
        </div>
      );
    } else if (viewMode === 'term') {
      // Create term structure view (vol vs expiry for ATM options)
      const strikes = [...new Set(surfaceData.map(p => p.x))].sort((a, b) => a - b);
      const atmStrike = strikes[Math.floor(strikes.length / 2)]; // Middle strike as ATM proxy
      
      const termData = surfaceData.filter(p => 
        Math.abs(p.x - atmStrike) < 0.0001 // Find points with ATM strike
      );
      
      if (termData.length === 0) {
        return (
          <div className="h-80 flex items-center justify-center bg-gray-100 rounded-lg">
            <p className="text-gray-600">No data available for term structure view</p>
          </div>
        );
      }
      
      // Sort by expiry
      termData.sort((a, b) => a.y - b.y);
      
      // Find min/max for scaling
      const minVol = Math.min(...termData.map(p => p.z));
      const maxVol = Math.max(...termData.map(p => p.z));
      const range = maxVol - minVol;
      
      // Render SVG chart
      return (
        <div className="h-80 bg-white">
          <h3 className="text-center mb-2 font-medium">Term Structure (ATM Strike: {atmStrike})</h3>
          <svg width="100%" height="90%" viewBox="0 0 800 400" preserveAspectRatio="none">
            {/* X and Y axes */}
            <line x1="50" y1="350" x2="750" y2="350" stroke="black" />
            <line x1="50" y1="50" x2="50" y2="350" stroke="black" />
            
            {/* X axis labels (expiries) */}
            {termData.map((point, i) => (
              <text
                key={i}
                x={50 + (i / (termData.length - 1)) * 700}
                y="370"
                textAnchor="middle"
                fontSize="12"
              >
                {point.y}d
              </text>
            ))}
            
            {/* Y axis labels (volatility) */}
            {[minVol, (minVol + maxVol) / 2, maxVol].map((vol, i) => (
              <text
                key={i}
                x="40"
                y={350 - (i * 150)}
                textAnchor="end"
                fontSize="12"
              >
                {vol.toFixed(1)}%
              </text>
            ))}
            
            {/* Axis titles */}
            <text x="400" y="390" textAnchor="middle" fontSize="14">Days to Expiry</text>
            <text x="15" y="200" textAnchor="middle" fontSize="14" transform="rotate(-90 15,200)">Implied Vol (%)</text>
            
            {/* Draw the term structure */}
            {termData.length > 1 && (
              <path
                d={termData.map((point, i) => {
                  const x = 50 + (i / (termData.length - 1)) * 700;
                  const y = 350 - ((point.z - minVol) / range) * 300;
                  return i === 0 ? `M ${x} ${y}` : `L ${x} ${y}`;
                }).join(' ')}
                fill="none"
                stroke="#3b82f6"
                strokeWidth="2"
              />
            )}
            
            {/* Plot points */}
            {termData.map((point, i) => (
              <circle
                key={i}
                cx={50 + (i / (termData.length - 1)) * 700}
                cy={350 - ((point.z - minVol) / range) * 300}
                r="4"
                fill="#3b82f6"
              />
            ))}
          </svg>
        </div>
      );
    }
    
    return null;
  };
  
  // Manual rendering of the surface using HTML/CSS (fallback visualization)
  const renderFallbackVisualization = () => {
    // Determine color scale
    const getVolColor = (vol) => {
      const minVol = metrics.volRange?.[0] || 0;
      const maxVol = metrics.volRange?.[1] || 0.4;
      const range = maxVol - minVol;
      
      // Normalize volatility to 0-1 range
      const normalizedVol = range > 0 ? (vol - minVol) / range : 0.5;
      
      // Generate color from blue (low vol) to red (high vol)
      const r = Math.round(255 * normalizedVol);
      const b = Math.round(255 * (1 - normalizedVol));
      return `rgb(${r}, 100, ${b})`;
    };
    
    // Group surface data by strike
    const strikeGroups = {};
    surfaceData.forEach(point => {
      if (!strikeGroups[point.x]) {
        strikeGroups[point.x] = [];
      }
      strikeGroups[point.x].push(point);
    });
    
    // Get unique strikes and expiries
    const strikes = Object.keys(strikeGroups).map(Number).sort((a, b) => a - b);
    const expiries = Array.from(new Set(surfaceData.map(p => p.y))).sort((a, b) => a - b);
    
    // Render a simplified heatmap version of the surface
    return (
      <div className="overflow-x-auto">
        <table className="min-w-full bg-white border border-gray-200">
          <thead>
            <tr>
              <th className="border border-gray-200 px-2 py-1">Exp / Strike</th>
              {strikes.map(strike => (
                <th key={strike} className="border border-gray-200 px-2 py-1 text-xs">
                  {strike}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {expiries.map(expiry => (
              <tr key={expiry}>
                <td className="border border-gray-200 px-2 py-1 text-xs font-medium">
                  {expiry} days
                </td>
                {strikes.map(strike => {
                  // Find the data point
                  const point = surfaceData.find(p => p.x === strike && p.y === expiry);
                  return (
                    <td 
                      key={`${strike}-${expiry}`} 
                      className="border border-gray-200 px-2 py-1 text-center text-xs"
                      style={{ 
                        backgroundColor: point ? getVolColor(point.z / 100) : 'white',
                        color: 'white',
                        width: '40px',
                        height: '20px'
                      }}
                    >
                      {point ? point.z.toFixed(1) : ''}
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
  
  // Render the 2D slices of the volatility surface
  const renderSlices = () => {
    // If no data, don't render
    if (!surfaceData.length) return null;
    
    // Get unique strikes and expiries
    const uniqueStrikes = Array.from(new Set(surfaceData.map(p => p.x))).sort((a, b) => a - b);
    const uniqueExpiries = Array.from(new Set(surfaceData.map(p => p.y))).sort((a, b) => a - b);
    
    // Prepare data for strike slice (volatility smile)
    const midExpiry = uniqueExpiries[Math.floor(uniqueExpiries.length / 2)];
    const strikeSlice = surfaceData
      .filter(p => p.y === midExpiry)
      .sort((a, b) => a.x - b.x);
    
    // Prepare data for expiry slice (term structure)
    const atmStrike = uniqueStrikes.find(s => Math.abs(s / spotPrice - 1) < 0.05) || uniqueStrikes[Math.floor(uniqueStrikes.length / 2)];
    const expirySlice = surfaceData
      .filter(p => p.x === atmStrike)
      .sort((a, b) => a.y - b.y);
    
    return (
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
        {/* Volatility Smile Chart */}
        <div>
          <h3 className="text-lg font-semibold mb-2">Volatility Smile ({midExpiry} days)</h3>
          <div className="bg-white rounded-lg p-4" style={{ height: '250px' }}>
            <svg width="100%" height="100%" viewBox="0 0 400 200" preserveAspectRatio="none">
              {/* X and Y axes */}
              <line x1="50" y1="170" x2="380" y2="170" stroke="black" />
              <line x1="50" y1="30" x2="50" y2="170" stroke="black" />
              
              {/* X axis labels (strikes) */}
              {strikeSlice.map((point, i) => (
                <text
                  key={i}
                  x={50 + (i / (strikeSlice.length - 1)) * 330}
                  y="190"
                  textAnchor="middle"
                  fontSize="10"
                >
                  {point.x}
                </text>
              ))}
              
              {/* Y axis labels (volatility) */}
              {[0, 25, 50, 75, 100].map((vol, i) => (
                <text
                  key={i}
                  x="30"
                  y={170 - (vol / 100) * 140}
                  textAnchor="end"
                  fontSize="10"
                >
                  {vol}%
                </text>
              ))}
              
              {/* Draw the volatility smile */}
              {strikeSlice.length > 1 && (
                <path
                  d={strikeSlice.map((point, i) => {
                    const x = 50 + (i / (strikeSlice.length - 1)) * 330;
                    const y = 170 - (point.z / 100) * 140;
                    return i === 0 ? `M ${x} ${y}` : `L ${x} ${y}`;
                  }).join(' ')}
                  fill="none"
                  stroke="#3b82f6"
                  strokeWidth="2"
                />
              )}
              
              {/* Plot points */}
              {strikeSlice.map((point, i) => (
                <circle
                  key={i}
                  cx={50 + (i / (strikeSlice.length - 1)) * 330}
                  cy={170 - (point.z / 100) * 140}
                  r="3"
                  fill="#3b82f6"
                />
              ))}
            </svg>
          </div>
        </div>
        
        {/* Term Structure Chart */}
        <div>
          <h3 className="text-lg font-semibold mb-2">Term Structure (ATM Strike: {atmStrike})</h3>
          <div className="bg-white rounded-lg p-4" style={{ height: '250px' }}>
            <svg width="100%" height="100%" viewBox="0 0 400 200" preserveAspectRatio="none">
              {/* X and Y axes */}
              <line x1="50" y1="170" x2="380" y2="170" stroke="black" />
              <line x1="50" y1="30" x2="50" y2="170" stroke="black" />
              
              {/* X axis labels (expiries) */}
              {expirySlice.map((point, i) => (
                <text
                  key={i}
                  x={50 + (i / (expirySlice.length - 1)) * 330}
                  y="190"
                  textAnchor="middle"
                  fontSize="10"
                >
                  {point.y}d
                </text>
              ))}
              
              {/* Y axis labels (volatility) */}
              {[0, 25, 50, 75, 100].map((vol, i) => (
                <text
                  key={i}
                  x="30"
                  y={170 - (vol / 100) * 140}
                  textAnchor="end"
                  fontSize="10"
                >
                  {vol}%
                </text>
              ))}
              
              {/* Draw the term structure */}
              {expirySlice.length > 1 && (
                <path
                  d={expirySlice.map((point, i) => {
                    const x = 50 + (i / (expirySlice.length - 1)) * 330;
                    const y = 170 - (point.z / 100) * 140;
                    return i === 0 ? `M ${x} ${y}` : `L ${x} ${y}`;
                  }).join(' ')}
                  fill="none"
                  stroke="#8b5cf6"
                  strokeWidth="2"
                />
              )}
              
              {/* Plot points */}
              {expirySlice.map((point, i) => (
                <circle
                  key={i}
                  cx={50 + (i / (expirySlice.length - 1)) * 330}
                  cy={170 - (point.z / 100) * 140}
                  r="3"
                  fill="#8b5cf6"
                />
              ))}
            </svg>
          </div>
        </div>
      </div>
    );
  };
  
  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="flex justify-between items-center">
          <span>Volatility Surface Analysis</span>
          <div className="flex space-x-2">
            <select
              value={viewMode}
              onChange={(e) => setViewMode(e.target.value)}
              className="px-3 py-1 border rounded text-sm"
            >
              <option value="3d">3D Surface</option>
              <option value="skew">Vol Skew</option>
              <option value="term">Term Structure</option>
            </select>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Surface controls */}
          <div>
            <h3 className="text-lg font-semibold mb-4">Surface Parameters</h3>
            <div className="space-y-4">
              <div className="flex items-center">
                <input
                  type="checkbox"
                  id="useRealData"
                  name="useRealData"
                  checked={surfaceConfig.useRealData}
                  onChange={handleConfigChange}
                  className="mr-2"
                />
                <label htmlFor="useRealData" className="text-sm font-medium">
                  Use Real Position Data
                </label>
              </div>
              
              <div>
                <div className="flex justify-between mb-1">
                  <label className="text-sm font-medium text-gray-700">
                    ATM Volatility ({(surfaceConfig.atmVol * 100).toFixed(1)}%)
                  </label>
                  <span className="text-xs text-gray-500">
                    Actual: {(metrics.atmVol * 100).toFixed(1)}%
                  </span>
                </div>
                <input
                  type="range"
                  name="atmVol"
                  min="0.05"
                  max="0.5"
                  step="0.01"
                  value={surfaceConfig.atmVol}
                  onChange={handleConfigChange}
                  disabled={surfaceConfig.useRealData}
                  className="w-full"
                />
              </div>
              
              <div>
                <div className="flex justify-between mb-1">
                  <label className="text-sm font-medium text-gray-700">
                    Skew Factor ({(surfaceConfig.skew * 100).toFixed(1)}%)
                  </label>
                  <span className="text-xs text-gray-500">
                    Actual: {(metrics.skew * 100).toFixed(1)}%
                  </span>
                </div>
                <input
                  type="range"
                  name="skew"
                  min="-0.5"
                  max="0.5"
                  step="0.05"
                  value={surfaceConfig.skew}
                  onChange={handleConfigChange}
                  disabled={surfaceConfig.useRealData}
                  className="w-full"
                />
                <div className="flex justify-between text-xs text-gray-500">
                  <span>Put Skew</span>
                  <span>Symmetric</span>
                  <span>Call Skew</span>
                </div>
              </div>
              
              <div>
                <div className="flex justify-between mb-1">
                  <label className="text-sm font-medium text-gray-700">
                    Term Structure ({(surfaceConfig.term * 100).toFixed(0)}%)
                  </label>
                  <span className="text-xs text-gray-500">
                    Actual: {(metrics.term * 100).toFixed(0)}%
                  </span>
                </div>
                <input
                  type="range"
                  name="term"
                  min="-0.5"
                  max="0.5"
                  step="0.05"
                  value={surfaceConfig.term}
                  onChange={handleConfigChange}
                  disabled={surfaceConfig.useRealData}
                  className="w-full"
                />
                <div className="flex justify-between text-xs text-gray-500">
                  <span>Inverted</span>
                  <span>Flat</span>
                  <span>Normal</span>
                </div>
              </div>
              
              <div className="p-4 bg-blue-50 rounded-lg">
                <h4 className="font-medium text-gray-800 mb-3">Surface Metrics</h4>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span>ATM Volatility:</span>
                    <span className="font-medium">{(metrics.atmVol * 100).toFixed(1)}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Volatility Skew:</span>
                    <span className="font-medium">{(metrics.skew * 100).toFixed(1)}%</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Term Structure:</span>
                    <span className="font-medium">
                      {metrics.term > 0 ? '+' : ''}{(metrics.term * 100).toFixed(0)}%
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Vol Range:</span>
                    <span className="font-medium">
                      {metrics.volRange ? 
                        `${(metrics.volRange[0] * 100).toFixed(1)}% - ${(metrics.volRange[1] * 100).toFixed(1)}%` : 
                        'N/A'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
          
          {/* 3D Visualization */}
          <div className="lg:col-span-2">
            <h3 className="text-lg font-semibold mb-4">
              {viewMode === '3d' ? '3D Volatility Surface' : 
               viewMode === 'skew' ? 'Volatility Skew Analysis' : 
               'Volatility Term Structure'}
            </h3>
            
            {/* 3D Surface Visualization (Plotly) */}
            {renderPlotlyPlot()}
            
            {/* Fallback Visualization */}
            <div className="mt-4">
              {renderFallbackVisualization()}
              {renderSlices()}
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default VolatilitySurface3D;