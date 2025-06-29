import React from 'react';
import { MTMDisplay } from './MTMDisplay';

/**
 * Report Summary component for displaying key portfolio metrics
 */
export const ReportSummary = ({ portfolioData, comparisonData = null, isComparing = false }) => {
  if (!portfolioData || Object.keys(portfolioData).length === 0) return null;

  // Calculate total PnL across all portfolios
  const totalPnL = Object.values(portfolioData).reduce((total, portfolio) => 
    total + portfolio.mtm, 0
  );
  
  // Calculate comparison values if comparison data is provided
  const comparisonTotalPnL = comparisonData 
    ? Object.values(comparisonData).reduce((total, portfolio) => total + portfolio.mtm, 0)
    : 0;
  const pnlDifference = isComparing ? totalPnL - comparisonTotalPnL : 0;

  // Count active products and contracts
  const activeProducts = new Set();
  const totalPositions = {
    count: 0,
    value: 0
  };

  // Calculate PnL by portfolio type
  const portfolioTypesPnL = {
    'DIRECTIONAL': 0,
    'VOL': 0,
    'CALENDAR': 0,
    'PRODUCT': 0,
    'EXCHANGE': 0,
    'OTHER': 0
  };
  
  // Calculate comparison PnL by portfolio type
  const comparisonPortfolioTypesPnL = {
    'DIRECTIONAL': 0,
    'VOL': 0,
    'CALENDAR': 0,
    'PRODUCT': 0,
    'EXCHANGE': 0,
    'OTHER': 0
  };

  // Process data to populate metrics
  Object.entries(portfolioData).forEach(([name, data]) => {
    // Determine portfolio type
    let portfolioType = 'OTHER';
    if (name === 'DIRECTIONAL') {
      portfolioType = 'DIRECTIONAL';
    } else if (name.endsWith('VOL')) {
      portfolioType = 'VOL';
    } else if (name.endsWith('CALENDAR')) {
      portfolioType = 'CALENDAR';
    } else if (name.includes('PRODUCT')) {
      portfolioType = 'PRODUCT';
    } else if (name.includes('EXCHANGE')) {
      portfolioType = 'EXCHANGE';
    }

    // Add to portfolio type PnL
    portfolioTypesPnL[portfolioType] += data.mtm || 0;

    // Count products
    data.products.forEach(product => activeProducts.add(product));

    // Count positions and total value
    Object.values(data.positions).forEach(monthPositions => {
      Object.entries(monthPositions).forEach(([product, position]) => {
        if (position?.lots && position.lots !== 0) {
          totalPositions.count++;
          totalPositions.value += Math.abs(position.lots);
        }
      });
    });
  });
  
  // Process comparison data if available
  if (comparisonData && isComparing) {
    Object.entries(comparisonData).forEach(([name, data]) => {
      // Determine portfolio type
      let portfolioType = 'OTHER';
      if (name === 'DIRECTIONAL') {
        portfolioType = 'DIRECTIONAL';
      } else if (name.endsWith('VOL')) {
        portfolioType = 'VOL';
      } else if (name.endsWith('CALENDAR')) {
        portfolioType = 'CALENDAR';
      } else if (name.includes('PRODUCT')) {
        portfolioType = 'PRODUCT';
      } else if (name.includes('EXCHANGE')) {
        portfolioType = 'EXCHANGE';
      }
      
      // Add to comparison portfolio type PnL
      comparisonPortfolioTypesPnL[portfolioType] += data.mtm || 0;
    });
  }

  // Get today's date formatted
  const today = new Date();
  const dateFormatted = today.toLocaleDateString('en-US', {
    year: 'numeric', 
    month: 'long', 
    day: 'numeric'
  });
  
  // Get time formatted
  const timeFormatted = today.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit'
  });

  return (
    <div className="bg-white rounded-lg shadow-lg overflow-hidden mb-6">
      {/* Top header with title and timestamp */}
      <div className="bg-gradient-to-r from-gray-800 to-gray-700 p-4 flex justify-between items-center">
        <h2 className="text-lg font-bold text-white">Portfolio Summary</h2>
        <div className="text-sm text-gray-200">
          Report generated: {dateFormatted} at {timeFormatted}
        </div>
      </div>
      
      {/* Summary metrics */}
      <div className="p-4">
        <div className="mb-4">
          {/* Total PnL */}
          <div className="bg-gray-50 p-3 rounded-lg border border-gray-200">
            <div className="text-sm font-medium text-gray-500 mb-1">Total PnL</div>
            <div className="flex justify-between items-center">
              <div className="text-2xl font-bold">
                <MTMDisplay value={totalPnL} fontSize="text-2xl" showPlusSign={true} />
              </div>
              {isComparing && pnlDifference !== 0 && (
                <div className={`text-sm font-medium ${pnlDifference >= 0 ? 'text-green-600' : 'text-red-600'} flex items-center`}>
                  <span className="mr-1">{pnlDifference >= 0 ? '▲' : '▼'}</span>
                  <MTMDisplay value={Math.abs(pnlDifference)} fontSize="text-sm" />
                </div>
              )}
            </div>
          </div>
        </div>
        
        {/* Portfolio Type PnL breakdown */}
        <div className="mt-4">
          <h3 className="text-sm font-medium text-gray-500 mb-2">PnL by Portfolio Type</h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            {Object.entries(portfolioTypesPnL).map(([type, pnl]) => {
              // Skip if no portfolios of this type or zero PnL
              if (pnl === 0) return null;
              
              const comparisonPnl = comparisonPortfolioTypesPnL[type] || 0;
              const difference = isComparing ? pnl - comparisonPnl : 0;
              
              return (
                <div key={type} className="bg-white rounded border border-gray-200 p-2">
                  <div className="text-xs font-medium text-gray-700">{type}</div>
                  <div className={`text-lg font-semibold ${pnl >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {pnl >= 0 ? '+' : '-'}${Math.abs(Math.round(pnl)).toLocaleString()}
                  </div>
                  {isComparing && difference !== 0 && (
                    <div className={`text-xs font-medium ${difference >= 0 ? 'text-green-600' : 'text-red-600'} flex items-center justify-center mt-1`}>
                      <span className="mr-1">{difference >= 0 ? '▲' : '▼'}</span>
                      ${Math.abs(Math.round(difference)).toLocaleString()}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};