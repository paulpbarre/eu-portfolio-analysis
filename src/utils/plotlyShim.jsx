/**
 * This is a standalone implementation of a Plotly surface plot for better compatibility
 * We'll create a pure React component that doesn't require plotly.js or react-plotly
 */
import React, { useEffect, useRef } from 'react';

// Fallback component when Plotly isn't available
const FallbackPlot = ({ data, layout, style }) => {
  return (
    <div 
      className="h-80 flex items-center justify-center bg-gray-100 rounded-lg"
      style={style || { width: '100%', height: '100%' }}
    >
      <div className="text-center">
        <p className="text-gray-600 mb-2">3D visualization not available</p>
        <p className="text-xs text-gray-500">Plotly.js is required for 3D visualization</p>
      </div>
    </div>
  );
};

// Create a custom plot component that uses a canvas for rendering
// This will be a simplified implementation that works for our specific use case
const CustomPlot = ({ data, layout, style }) => {
  const canvasRef = useRef(null);
  
  useEffect(() => {
    // Simple 3D projection of our volatility surface
    const renderSurface = () => {
      if (!canvasRef.current || !data || data.length === 0) return;
      
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      const width = canvas.width;
      const height = canvas.height;
      
      // Clear canvas
      ctx.clearRect(0, 0, width, height);
      
      // Set up scaling
      const surfaceData = data[0];
      if (!surfaceData || !surfaceData.x || !surfaceData.y || !surfaceData.z) return;
      
      const xValues = surfaceData.x || [];
      const yValues = surfaceData.y || [];
      const zMatrix = surfaceData.z || [];
      
      if (xValues.length === 0 || yValues.length === 0 || zMatrix.length === 0) return;
      
      // Find min/max values for normalization
      const xMin = Math.min(...xValues);
      const xMax = Math.max(...xValues);
      const yMin = Math.min(...yValues);
      const yMax = Math.max(...yValues);
      
      let zMin = Infinity;
      let zMax = -Infinity;
      for (let i = 0; i < zMatrix.length; i++) {
        for (let j = 0; j < zMatrix[i].length; j++) {
          if (zMatrix[i][j] < zMin) zMin = zMatrix[i][j];
          if (zMatrix[i][j] > zMax) zMax = zMatrix[i][j];
        }
      }
      
      // Draw a simple heatmap representation of the surface
      const cellWidth = width / xValues.length;
      const cellHeight = height / yValues.length;
      
      for (let i = 0; i < zMatrix.length; i++) {
        for (let j = 0; j < zMatrix[i].length; j++) {
          if (i < yValues.length && j < xValues.length) {
            const x = j * cellWidth;
            const y = i * cellHeight;
            
            // Normalize z value
            const z = zMatrix[i][j];
            const normalizedZ = (z - zMin) / (zMax - zMin);
            
            // Color based on z value (blue to red)
            const r = Math.round(255 * normalizedZ);
            const b = Math.round(255 * (1 - normalizedZ));
            ctx.fillStyle = `rgb(${r}, 100, ${b})`;
            
            ctx.fillRect(x, y, cellWidth, cellHeight);
            
            // Add cell borders
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.2)';
            ctx.strokeRect(x, y, cellWidth, cellHeight);
          }
        }
      }
      
      // Draw axes
      ctx.strokeStyle = 'black';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, height);
      ctx.lineTo(width, height);
      ctx.stroke();
      
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, height);
      ctx.stroke();
      
      // Draw labels
      ctx.fillStyle = 'black';
      ctx.font = '12px Arial';
      ctx.fillText('Strike', width / 2, height - 5);
      ctx.save();
      ctx.rotate(-Math.PI / 2);
      ctx.fillText('Days to Expiry', -height / 2, 15);
      ctx.restore();
      
      // Draw legend
      const legendWidth = 20;
      const legendHeight = height * 0.8;
      const legendX = width - 40;
      const legendY = height * 0.1;
      
      // Draw gradient legend
      const gradient = ctx.createLinearGradient(legendX, legendY, legendX, legendY + legendHeight);
      gradient.addColorStop(0, 'rgb(255, 100, 0)'); // High values (red)
      gradient.addColorStop(1, 'rgb(0, 100, 255)'); // Low values (blue)
      
      ctx.fillStyle = gradient;
      ctx.fillRect(legendX, legendY, legendWidth, legendHeight);
      
      // Draw legend border
      ctx.strokeStyle = 'black';
      ctx.strokeRect(legendX, legendY, legendWidth, legendHeight);
      
      // Legend labels
      ctx.fillStyle = 'black';
      ctx.fillText(`${Math.round(zMax)}%`, legendX + legendWidth + 5, legendY + 10);
      ctx.fillText(`${Math.round(zMin)}%`, legendX + legendWidth + 5, legendY + legendHeight);
      ctx.fillText('IV', legendX + legendWidth + 5, legendY + legendHeight / 2);
    };
    
    renderSurface();
  }, [data, layout]);
  
  return (
    <div style={style || { width: '100%', height: '100%' }}>
      <canvas 
        ref={canvasRef} 
        width={800} 
        height={600} 
        style={{ width: '100%', height: '100%' }}
      />
    </div>
  );
};

// Export a component for compatibility with Plotly API
const Plot = ({ data, layout, useResizeHandler, style }) => {
  // Only show our custom implementation if it's a surface plot
  const isSurfacePlot = data && data.length > 0 && data[0]?.type === 'surface';
  
  if (isSurfacePlot) {
    return <CustomPlot data={data} layout={layout} style={style} />;
  } else {
    return <FallbackPlot data={data} layout={layout} style={style} />;
  }
};

// Mock Plotly object for API compatibility
const Plotly = {
  newPlot: () => console.log('Plotly.newPlot called but using fallback'),
  react: () => console.log('Plotly.react called but using fallback'),
  purge: () => console.log('Plotly.purge called but using fallback'),
  d3: {},
  version: 'custom-fallback'
};

export { Plot, Plotly };