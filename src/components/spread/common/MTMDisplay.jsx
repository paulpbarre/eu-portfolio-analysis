import React from 'react';

/**
 * MTM Display component with color intensity based on value
 */
export const MTMDisplay = ({ value, showPlusSign = false, fontSize = 'text-md', fontWeight = 'font-medium' }) => {
  const numericValue = typeof value === 'string' ? parseFloat(value) : value;
  
  if (numericValue === undefined || numericValue === null || isNaN(numericValue)) {
    return null;
  }
  
  const maxIntensity = 100000;
  const intensity = Math.min(Math.abs(numericValue) / maxIntensity, 1);

  const getColor = () => {
    if (numericValue > 0) {
      return `rgba(0, ${Math.floor(120 + (intensity * 80))}, 50, ${0.3 + (intensity * 0.6)})`;
    } else if (numericValue < 0) {
      return `rgba(${Math.floor(150 + (intensity * 75))}, 30, 30, ${0.3 + (intensity * 0.6)})`;
    }
    return 'text-gray-600';
  };

  // For better display, we'll use a more prominent but compact style
  return (
    <div className={`${fontSize} ${fontWeight} leading-none px-2 py-1 rounded inline-block align-middle`} 
         style={{ 
           color: numericValue > 0 ? 'white' : 'white',
           backgroundColor: getColor(),
           boxShadow: '0 1px 2px rgba(0,0,0,0.05)'
         }}>
      {numericValue > 0 && showPlusSign ? '+' : ''}
      {numericValue < 0 ? '-' : ''}${Math.abs(Math.round(numericValue)).toLocaleString()}
    </div>
  );
};

/**
 * PnL display component with red/green coloring
 */
export const PnLDisplay = ({ 
  value, 
  defaultValue = '', 
  fontSize = 'text-sm',
  fontWeight = '',
  intensityBased = false 
}) => {
  if (value === undefined || value === null || isNaN(value) || value === 0) return defaultValue;
  
  // If using intensity-based coloring
  if (intensityBased) {
    const maxIntensity = 100000;
    const intensity = Math.min(Math.abs(value) / maxIntensity, 1);
    
    const getColor = () => {
      if (value > 0) {
        return `rgba(0, ${Math.floor(100 + (intensity * 100))}, 0, ${0.5 + (intensity * 0.5)})`;
      } else {
        return `rgba(${Math.floor(180 + (intensity * 75))}, 0, 0, ${0.5 + (intensity * 0.5)})`;
      }
    };
    
    return (
      <span className={`${fontSize} ${fontWeight}`} style={{ color: getColor() }}>
        {value >= 0 ? '' : '-'}${Math.abs(Math.round(value)).toLocaleString()}
      </span>
    );
  }
  
  // Default red/green coloring - using more muted colors
  return (
    <span className={`${fontSize} ${fontWeight} ${value >= 0 ? 'text-green-700' : 'text-red-600'}`}>
      {value >= 0 ? '' : '-'}${Math.abs(Math.round(value)).toLocaleString()}
    </span>
  );
};