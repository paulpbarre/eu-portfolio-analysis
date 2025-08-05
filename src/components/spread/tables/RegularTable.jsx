import React, { useMemo } from 'react';
import { MTMDisplay } from '../common/MTMDisplay';
import { CurrencyMTMDisplay, CurrencyMTMTotals } from '../common/CurrencyDisplay';
import { productNameMap } from '../../../utils/spread/constants';
import { getFormattedMonth, formatNumber, getMonthValue, getVolumeMultiplier } from '../../../utils/spread/formatters';

/**
 * Enhanced Regular table component with FX product support
 */
export const RegularTable = ({ 
  name, 
  data, 
  showNotional = false,
  fullWidth = false,
  comparisonData = null,
  isComparing = false
}) => {
  if (!data || !data.positions || !data.products) {
    return null;
  }

  // Filter months with positions for any product
  const activeMonths = useMemo(() => {
    return Object.keys(data.positions).filter(month => {
      return data.products.some(product => {
        const position = data.positions[month][product];
        if (!position) return false;
        
        // For FX products, check additional properties
        if (product === 'NZDUSD' || product === 'EURUSD') {
          return position.lots !== 0 || position.Delta_inlots !== 0;
        }
        
        return position.lots !== 0;
      });
    });
  }, [data.positions, data.products]);
  
  // Filter products with at least one non-zero position
  const activeProducts = useMemo(() => {
    return data.products.filter(product => {
      return Object.values(data.positions).some(month => {
        const position = month[product];
        if (!position) return false;
        
        // For FX products, check additional properties
        if (product === 'NZDUSD' || product === 'EURUSD' || product === 'CME EURUSD') {
          return position.lots !== 0 || position.Delta_inlots !== 0;
        }
        
        return position.lots !== 0;
      });
    });
  }, [data.positions, data.products]);

  // Sort months by their numeric value, handling both standard and maturity date formats
  const sortedMonths = useMemo(() => {
    return activeMonths.sort((a, b) => {
      const valueA = getMonthValue(a);
      const valueB = getMonthValue(b);
      return valueA - valueB;
    });
  }, [activeMonths]);
  
  // Determine portfolio type for volume multiplier calculations
  const portfolioType = name.includes('PRODUCT') ? 'PRODUCT' : 
                      name.includes('EXCHANGE') ? 'EXCHANGE' : '';

  // Calculate notional values for specific portfolios (only for standard products)
  const calculateNotionalValues = () => {
    const notionals = {
      'NZ-MILK': 0,
      'EU-SMP-MA': 0
    };

    // Standard SGX and EEX notional calculations
    if (name === 'SGXPRODUCT' || name.includes('SMPEXCHANGE')) {
      sortedMonths.forEach(month => {
        const positions = data.positions[month];
        
        if (name === 'SGXPRODUCT' && positions['NZ-MILK']) {
          const position = positions['NZ-MILK'];
          if (position.lots && position.WAPrice && !isNaN(position.lots) && !isNaN(position.WAPrice)) {
            notionals['NZ-MILK'] += position.WAPrice * position.lots * 6000;
          }
        }
        
        if (name.includes('SMPEXCHANGE') && positions['EU-SMP-MA']) {
          const position = positions['EU-SMP-MA'];
          if (position.lots && !isNaN(position.lots)) {
            const price = position.WAPrice || position.settlePrice;
            if (price && !isNaN(price)) {
              // Use signed lots to allow netting of long and short positions
              notionals['EU-SMP-MA'] += price * position.lots * 5;
            }
          }
        }
      });
    }
    
    return notionals;
  };

  const notionalValues = calculateNotionalValues();

  // Check if there are any active products with positions
  if (activeProducts.length === 0) {
    return null; // Don't render anything if there are no active products
  }

  return (
    <div className={`bg-white rounded-lg shadow-lg overflow-hidden ${fullWidth ? 'col-span-1' : ''}`}>
      <div className="px-4 py-3 bg-gradient-to-r from-gray-50 to-white border-b border-gray-200">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <h2 className="text-lg font-bold text-gray-900">{name}</h2>
            <div className="text-sm">
              <MTMDisplay value={data.mtm} showPlusSign={true} />
            </div>
          </div>
        </div>
      </div>
      
      {/* Show currency-specific MTM totals with FX rate editor ABOVE the table */}
      <div className="px-4 py-2 bg-gray-50 border-b border-gray-200">
        <CurrencyMTMTotals data={data} />
      </div>
      
      <div className="px-2 pt-2 pb-1">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-gray-100">
              <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 uppercase border-b border-gray-200 align-middle">Month</th>
              {activeProducts.map(product => (
                <th key={product} className="px-3 py-2 text-right text-xs font-semibold text-gray-600 uppercase border-b border-gray-200 align-middle whitespace-nowrap">
                  {productNameMap[product] || product}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sortedMonths.map((month, index) => {
              const positions = data.positions[month];
              return (
                <tr key={month} className={`border-b border-gray-100 ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'} hover:bg-gray-100`}>
                  <td className="px-3 py-2 text-sm font-medium text-gray-900 align-middle whitespace-nowrap">
                    {getFormattedMonth(month)}
                  </td>
                  {activeProducts.map(product => {
                    const position = positions[product];
                    if (!position) {
                      return <td key={product} className="px-3 py-2 text-right">&nbsp;</td>;
                    }
                    
                    // Use Delta_inlots for FX products if available
                    const volume = product === 'NZDUSD' || product === 'EURUSD' 
                      ? (position.Delta_inlots || position.lots)
                      : position.lots;
                    
                    const multiplier = getVolumeMultiplier(
                      productNameMap[product] || product,
                      portfolioType,
                      name
                    );
                    
                    const displayValue = volume && !isNaN(volume) 
                      ? Math.round(volume * multiplier).toLocaleString()
                      : '';
                    
                    const waPrice = position.WAPrice;
                    const openMTM = position.OpenMTM;
                    
                    // Determine background color based on volume
                    const volBg = volume > 0 ? 'bg-blue-50/50' : 
                                 volume < 0 ? 'bg-orange-50/50' : '';
                    
                    return (
                      <td key={product} className={`px-3 py-2 text-right align-top ${volume !== 0 ? volBg : ''}`}>
                        {/* Structured cell with fixed height layout */}
                        <div className="flex flex-col min-h-[2.5rem] justify-between">
                          {/* Volume - Top */}
                          <div className="text-right">
                            <span className="font-medium tabular-nums">
                              {displayValue}
                            </span>
                          </div>
                          
                          {/* WAPrice - Middle */}
                          <div className="text-right h-4">
                            {waPrice && !isNaN(waPrice) && waPrice !== 0 && (
                              <span className="text-xs text-gray-600 tabular-nums">
                                {product === 'CME EURUSD' 
                                  ? waPrice.toFixed(4) 
                                  : product === 'US-CHEESE'
                                    ? waPrice.toFixed(3)
                                    : formatNumber(waPrice, 2, product)}
                              </span>
                            )}
                          </div>
                          
                          {/* OpenMTM - Bottom */}
                          <div className="text-right">
                            {openMTM && !isNaN(openMTM) && openMTM !== 0 && (
                              <span className={`text-xs font-medium ${openMTM >= 0 ? 'text-green-700' : 'text-red-600'} tabular-nums`}>
                                {['NZ-MILK', 'NZDUSD'].includes(product) ? 'NZD ' :
                                ['EU-SMP-MA', 'EU-BUTTER-MA', 'EURUSD', 'CME EURUSD'].includes(product) ? '€' : 
                                '$'}
                                {Math.abs(openMTM).toLocaleString()}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                    );
                  })}
                </tr>
              );
            })}
            
            {/* Totals row */}
            <tr className="bg-black text-white font-medium border-t border-gray-300">
              <td className="px-3 py-2 text-sm font-bold">Total</td>
              {activeProducts.map(product => {
                // Calculate total lots with special handling for FX products
                const totalLots = Object.values(data.positions)
                  .reduce((sum, pos) => {
                    const position = pos[product];
                    if (!position) return sum;
                    
                    // For FX products, prefer Delta_inlots if available
                    if (product === 'NZDUSD' || product === 'EURUSD' || product === 'CME EURUSD') {
                      const lots = position.Delta_inlots || position.lots;
                      return sum + (lots && !isNaN(lots) ? Number(lots) : 0);
                    }
                    
                    // For other products, use standard lots
                    const lots = position.lots;
                    return sum + (lots && !isNaN(lots) ? Number(lots) : 0);
                  }, 0);

                const multiplier = getVolumeMultiplier(
                  productNameMap[product] || product,
                  portfolioType,
                  name
                );

                const displayTotal = totalLots !== 0
                  ? Math.round(totalLots * multiplier).toLocaleString()
                  : '0';
                
                const totalMTM = Object.values(data.positions)
                  .reduce((sum, pos) => {
                    const mtm = pos[product]?.OpenMTM;
                    return sum + (mtm && !isNaN(mtm) ? Number(mtm) : 0);
                  }, 0);
                
                // Calculate comparison totals if comparison data is provided
                let comparisonTotalLots = 0;
                let comparisonTotalMTM = 0;
                if (comparisonData && isComparing && comparisonData.positions) {
                  comparisonTotalLots = Object.values(comparisonData.positions)
                    .reduce((sum, pos) => {
                      const position = pos[product];
                      if (!position) return sum;
                      
                      if (product === 'NZDUSD' || product === 'EURUSD' || product === 'CME EURUSD') {
                        const lots = position.Delta_inlots || position.lots;
                        return sum + (lots && !isNaN(lots) ? Number(lots) : 0);
                      }
                      
                      const lots = position.lots;
                      return sum + (lots && !isNaN(lots) ? Number(lots) : 0);
                    }, 0);
                    
                  comparisonTotalMTM = Object.values(comparisonData.positions)
                    .reduce((sum, pos) => {
                      const mtm = pos[product]?.OpenMTM;
                      return sum + (mtm && !isNaN(mtm) ? Number(mtm) : 0);
                    }, 0);
                }
                
                const lotsDifference = totalLots - comparisonTotalLots;
                const mtmDifference = totalMTM - comparisonTotalMTM;
                
                // Text color based on total lots
                const textColor = totalLots > 0 ? 'text-blue-400' : 
                                 totalLots < 0 ? 'text-orange-400' : 'text-white';

                return (
                  <td key={product} className="px-3 py-2 text-right align-middle">
                    <div className={`font-bold tabular-nums flex items-center justify-end ${textColor}`}>
                      {isComparing && lotsDifference !== 0 && (
                        <span className="mr-1">{lotsDifference > 0 ? '▲' : '▼'}</span>
                      )}
                      {displayTotal}
                    </div>
                    {totalMTM !== 0 && (
                      <div className="text-xs font-medium tabular-nums mt-1 flex items-center justify-end">
                        <span className={`px-1 py-0.5 rounded font-bold ${totalMTM >= 0 ? 'bg-green-600 text-white' : 'bg-red-600 text-white'}`}>
                          {isComparing && mtmDifference !== 0 && (
                            <span className="mr-1">{mtmDifference > 0 ? '▲' : '▼'}</span>
                          )}
                          {['NZ-MILK', 'NZDUSD'].includes(product) ? 'NZD ' :
                          ['EU-SMP-MA', 'EU-BUTTER-MA', 'EURUSD', 'CME EURUSD'].includes(product) ? '€' : 
                          '$'}
                          {Math.abs(Math.round(totalMTM)).toLocaleString()}
                        </span>
                      </div>
                    )}
                  </td>
                );
              })}
            </tr>
          </tbody>
        </table>

        {/* Show notional values for standard products only */}
        <div className="mt-4 pb-2 text-sm">
          {showNotional && (name === 'SGXPRODUCT' || name.includes('SMPEXCHANGE')) && (
            <>
              {name === 'SGXPRODUCT' && notionalValues['NZ-MILK'] !== 0 && (
                <div className="text-gray-600">
                  MKP notional: NZD {notionalValues['NZ-MILK'].toLocaleString()}
                </div>
              )}
              {name.includes('SMPEXCHANGE') && notionalValues['EU-SMP-MA'] !== 0 && (
                <div className="text-gray-600">
                  EEX SMP notional: € {notionalValues['EU-SMP-MA'].toLocaleString()}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};