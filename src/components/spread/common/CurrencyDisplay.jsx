import React, { useState, useEffect } from 'react';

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

// Updated CurrencyMTMTotals component with exchange rate editor
export const CurrencyMTMTotals = ({ data }) => {
  const [showDetails, setShowDetails] = useState(false);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [exchangeRates, setExchangeRates] = useState(getStoredExchangeRates());
  
  // Calculate MTM by currency
  const openMTMByCurrency = {
    USD: 0,
    NZD: 0,
    EUR: 0
  };

  // Sum up OpenMTM by currency for all products and months
  data.products.forEach(product => {
    Object.values(data.positions).forEach(monthPositions => {
      const position = monthPositions[product];
      if (position?.OpenMTM && !isNaN(position.OpenMTM)) {
        if (['NZ-MILK', 'NZDUSD'].includes(product)) {
          openMTMByCurrency.NZD += position.OpenMTM;
        } else if (['EU-SMP-MA', 'EU-BUTTER-MA', 'EURUSD', 'CME EURUSD'].includes(product)) {
          openMTMByCurrency.EUR += position.OpenMTM;
        } else {
          openMTMByCurrency.USD += position.OpenMTM;
        }
      }
    });
  });

  // Only render if there are non-zero currency totals
  const hasValues = Object.values(openMTMByCurrency).some(total => total !== 0);
  if (!hasValues) return null;
  
  // Calculate USD equivalent total using current exchange rates
  const usdEquivalent = openMTMByCurrency.USD + 
                      (openMTMByCurrency.EUR * exchangeRates.EUR) + 
                      (openMTMByCurrency.NZD * exchangeRates.NZD);
  
  // Check if we have multiple currencies with values
  const hasMultipleCurrencies = Object.values(openMTMByCurrency).filter(v => v !== 0).length > 1;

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
        
        {/* Exchange rate editor button */}
        {hasMultipleCurrencies && (
          <button 
            onClick={() => setIsEditorOpen(true)}
            className="text-xs bg-blue-100 hover:bg-blue-200 px-2 py-1 rounded-md text-blue-700 ml-2 transition-colors shadow-sm"
            title="Edit exchange rates"
          >
            FX Rates
          </button>
        )}
        
        {/* Toggle button for details when multiple currencies exist */}
        {hasMultipleCurrencies && (
          <button 
            onClick={() => setShowDetails(!showDetails)}
            className="text-xs text-blue-600 hover:text-blue-800 ml-2 underline"
          >
            {showDetails ? 'Hide details' : 'Show details'}
          </button>
        )}
      </div>
      
      {/* Currency breakdown (shown when toggled or when there's just one currency) */}
      {(showDetails || !hasMultipleCurrencies) && hasMultipleCurrencies && (
        <div className="flex flex-wrap items-center gap-3 text-xs mt-2 pl-2 bg-gray-50 p-2 rounded-md">
          {Object.entries(openMTMByCurrency).map(([currency, total]) => {
            if (total === 0) return null;
            const symbol = currency === 'USD' ? '$' : currency === 'EUR' ? '€' : 'NZD';
            const mtmColor = total >= 0 ? 'text-green-700 bg-green-50' : 'text-red-700 bg-red-50';
            
            return (
              <span key={currency} className={`${mtmColor} px-2 py-1 rounded-md font-medium`}>
                {currency}: {total >= 0 ? '' : '-'}
                {symbol}{Math.abs(Math.round(total)).toLocaleString()}
              </span>
            );
          })}
          <span className="text-gray-600 text-xs font-medium bg-gray-100 px-2 py-1 rounded-md">
            EUR/USD: {exchangeRates.EUR.toFixed(4)}, NZD/USD: {exchangeRates.NZD.toFixed(4)}
          </span>
        </div>
      )}
      
      {/* Exchange Rate Editor Modal */}
      <ExchangeRateEditor 
        isOpen={isEditorOpen}
        onClose={() => setIsEditorOpen(false)}
        exchangeRates={exchangeRates}
        onSave={handleSaveRates}
      />
    </div>
  );
};