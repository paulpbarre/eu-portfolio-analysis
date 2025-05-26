import React, { useState, useEffect } from 'react';
import { getForwardCurvesCache } from '../../../utils/spread/forwardCurves';

/**
 * Generic currency display component
 */
export const CurrencyDisplay = ({ 
  value, 
  currency = 'USD', 
  decimals = 0, 
  showSymbol = true, 
  className = "" 
}) => {
  if (value === undefined || value === null) return null;
  
  const numValue = typeof value === 'string' ? parseFloat(value) : value;
  if (isNaN(numValue)) return null;
  
  // Format the number
  const formattedValue = numValue.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
  
  // Determine currency symbol
  let symbol = '';
  if (showSymbol) {
    switch (currency.toUpperCase()) {
      case 'USD':
        symbol = '$';
        break;
      case 'EUR':
        symbol = '€';
        break;
      case 'NZD':
        symbol = 'NZ$';
        break;
      default:
        symbol = currency + ' ';
    }
  }
  
  return (
    <span className={className}>
      {symbol}{formattedValue}
    </span>
  );
};

/**
 * Currency MTM display with product-based currency symbol
 */
export const CurrencyMTMDisplay = ({ product, value }) => {
  if (!value || isNaN(value) || value === 0) return null;
  
  const symbol = ['NZ-MILK', 'NZDUSD'].includes(product) ? 'NZD' :
                ['EU-SMP-MA', 'EU-BUTTER-MA', 'EURUSD', 'CME EURUSD'].includes(product) ? '€' : 
                '$';
  
  return (
    <div className={`text-xs tabular-nums ${value >= 0 ? 'text-green-700' : 'text-red-600'}`}>
      {symbol} {Math.abs(value).toLocaleString()}
    </div>
  );
};

/**
 * Exchange Rate Editor Modal Component
 */
const ExchangeRateEditor = ({ isOpen, onClose, exchangeRates, onSave }) => {
  const [rates, setRates] = useState({ ...exchangeRates });

  // Reset rates when modal opens
  useEffect(() => {
    if (isOpen) {
      setRates({ ...exchangeRates });
    }
  }, [isOpen, exchangeRates]);

  const handleRateChange = (currency, value) => {
    // Validate input is a positive number
    const numValue = parseFloat(value);
    if (!isNaN(numValue) && numValue > 0) {
      setRates(prev => ({ ...prev, [currency]: numValue }));
    } else if (value === '') {
      // Allow empty field during typing
      setRates(prev => ({ ...prev, [currency]: value }));
    }
  };

  const handleSave = () => {
    // Validate all rates are valid numbers before saving
    const validRates = { ...rates };
    let isValid = true;

    Object.entries(rates).forEach(([currency, rate]) => {
      const numRate = parseFloat(rate);
      if (isNaN(numRate) || numRate <= 0) {
        isValid = false;
      } else {
        validRates[currency] = numRate;
      }
    });

    if (isValid) {
      onSave(validRates);
      onClose();
    } else {
      alert('Please enter valid rates (positive numbers)');
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 w-80 shadow-xl">
        <h3 className="text-lg font-bold mb-4 text-gray-800">Edit Exchange Rates</h3>
        
        <div className="space-y-4">
          <div className="flex flex-col">
            <label className="text-sm font-medium text-gray-600 mb-1">EUR/USD</label>
            <div className="relative">
              <input
                type="number"
                step="0.0001"
                min="0.0001"
                value={rates.EUR}
                onChange={(e) => handleRateChange('EUR', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="e.g. 1.08"
              />
            </div>
            <p className="text-xs text-gray-500 mt-1">1 EUR = x USD</p>
          </div>
          
          <div className="flex flex-col">
            <label className="text-sm font-medium text-gray-600 mb-1">NZD/USD</label>
            <div className="relative">
              <input
                type="number"
                step="0.0001"
                min="0.0001"
                value={rates.NZD}
                onChange={(e) => handleRateChange('NZD', e.target.value)}
                className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="e.g. 0.61"
              />
            </div>
            <p className="text-xs text-gray-500 mt-1">1 NZD = x USD</p>
          </div>
        </div>

        <div className="flex justify-end gap-3 mt-6">
          <button
            className="px-4 py-2 bg-gray-300 hover:bg-gray-400 rounded-md text-gray-800 transition-colors"
            onClick={onClose}
          >
            Cancel
          </button>
          <button
            className="px-4 py-2 bg-blue-500 hover:bg-blue-600 rounded-md text-white transition-colors"
            onClick={handleSave}
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
};

// Get exchange rates from localStorage or use defaults
const getStoredExchangeRates = () => {
  try {
    const stored = localStorage.getItem('exchangeRates');
    if (stored) {
      return JSON.parse(stored);
    }
  } catch (error) {
    console.error('Error reading exchange rates from localStorage:', error);
  }
  
  // Default rates if nothing in localStorage
  return {
    EUR: 1.08,
    NZD: 0.61
  };
};

// Updated CurrencyMTMTotals component with forward curve display
export const CurrencyMTMTotals = ({ data }) => {
  const [showDetails, setShowDetails] = useState(false);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [exchangeRates, setExchangeRates] = useState(getStoredExchangeRates());
  const [forwardCurves, setForwardCurves] = useState(null);
  
  // Load forward curves info
  useEffect(() => {
    const curves = getForwardCurvesCache();
    if (curves && curves.EURUSD && curves.NZDUSD) {
      setForwardCurves(curves);
    }
  }, [data]);
  
  // Calculate MTM by currency and collect forward rates used
  const openMTMByCurrency = {
    USD: 0,
    NZD: 0,
    EUR: 0
  };
  
  const forwardRatesUsed = {
    EUR: new Set(),
    NZD: new Set()
  };

  // Sum up OpenMTM by currency for all products and months
  data.products.forEach(product => {
    Object.values(data.positions).forEach(monthPositions => {
      const position = monthPositions[product];
      if (position?.OpenMTM && !isNaN(position.OpenMTM)) {
        if (['NZ-MILK', 'NZDUSD'].includes(product)) {
          // For NZD products, OpenMTM is already in USD (converted using forward rates)
          openMTMByCurrency.USD += position.OpenMTM;
          if (position.forwardRate) {
            forwardRatesUsed.NZD.add(position.forwardRate.toFixed(4));
          }
        } else if (['EU-SMP-MA', 'EU-BUTTER-MA', 'EURUSD', 'CME EURUSD'].includes(product)) {
          // For EUR products, OpenMTM is already in USD (converted using forward rates)
          openMTMByCurrency.USD += position.OpenMTM;
          if (position.forwardRate) {
            forwardRatesUsed.EUR.add(position.forwardRate.toFixed(4));
          }
        } else {
          openMTMByCurrency.USD += position.OpenMTM;
        }
      }
    });
  });

  // Only render if there are non-zero currency totals
  const hasValues = openMTMByCurrency.USD !== 0;
  if (!hasValues) return null;
  
  // Since OpenMTM is already converted to USD using forward rates, use that directly
  const usdEquivalent = openMTMByCurrency.USD;
  
  // Check if we have FX products with forward rates
  const hasForwardRates = forwardRatesUsed.EUR.size > 0 || forwardRatesUsed.NZD.size > 0;

  // Handle saving exchange rates
  const handleSaveRates = (newRates) => {
    setExchangeRates(newRates);
    
    // Save to localStorage for persistence
    try {
      localStorage.setItem('exchangeRates', JSON.stringify(newRates));
    } catch (error) {
      console.error('Error saving exchange rates to localStorage:', error);
    }
  };

  return (
    <div className="pb-2">
      {/* Main USD display */}
      <div className="flex items-center gap-2">
        <span className="text-sm font-semibold text-gray-700">Open MTM (USD):</span>
        <span className={`text-sm font-bold px-2 py-1 rounded ${usdEquivalent >= 0 ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
          {usdEquivalent >= 0 ? '' : '-'}
          ${Math.abs(Math.round(usdEquivalent)).toLocaleString()}
        </span>
        
        {/* Forward curves indicator */}
        {hasForwardRates && (
          <span className="text-xs bg-purple-100 px-2 py-1 rounded-md text-purple-700 ml-2">
            Using Forward Curves
          </span>
        )}
        
        {/* Toggle button for details when forward rates exist */}
        {hasForwardRates && (
          <button 
            onClick={() => setShowDetails(!showDetails)}
            className="text-xs text-blue-600 hover:text-blue-800 ml-2 underline"
          >
            {showDetails ? 'Hide FX details' : 'Show FX details'}
          </button>
        )}
      </div>
      
      {/* Forward rate details (shown when toggled) */}
      {showDetails && hasForwardRates && (
        <div className="flex flex-col gap-2 text-xs mt-2 pl-2 bg-gray-50 p-3 rounded-md">
          <div className="font-medium text-gray-700">Forward Rates Used:</div>
          
          {forwardRatesUsed.EUR.size > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-gray-600">EUR/USD:</span>
              <span className="font-mono text-gray-800">
                {Array.from(forwardRatesUsed.EUR).sort().join(', ')}
              </span>
              {forwardCurves?.EURUSD && (
                <span className="text-gray-500 text-xs">
                  (Spot: {forwardCurves.EURUSD.spot?.toFixed(4)})
                </span>
              )}
            </div>
          )}
          
          {forwardRatesUsed.NZD.size > 0 && (
            <div className="flex items-center gap-2">
              <span className="text-gray-600">NZD/USD:</span>
              <span className="font-mono text-gray-800">
                {Array.from(forwardRatesUsed.NZD).sort().join(', ')}
              </span>
              {forwardCurves?.NZDUSD && (
                <span className="text-gray-500 text-xs">
                  (Spot: {forwardCurves.NZDUSD.spot?.toFixed(4)})
                </span>
              )}
            </div>
          )}
          
          {forwardCurves && (
            <div className="text-gray-500 text-xs mt-1">
              Forward curves loaded from CSV files
            </div>
          )}
        </div>
      )}
      
    </div>
  );
};