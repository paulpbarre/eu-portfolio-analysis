import React from 'react';
import { productNameMap } from '../../utils/spread/constants';
import { getMonthValue, getFormattedMonth } from '../../utils/spread/formatters';
import { getMTConversion } from '../../utils/spread/dataProcessor';

/**
 * Total Position section component
 */
export const TotalPosition = ({ portfolioData }) => {
  // Collect all unique products (excluding FX)
  const allProducts = Array.from(new Set(
    Object.values(portfolioData)
      .flatMap(p => p.products)
      .filter(product => !['NZDUSD', 'EURUSD', 'CME EURUSD'].includes(product))
  )).sort();

  // Get total positions across all books per month and product using Delta_MT
  const getTotalDeltaMT = (portfolios, month, product) => {
    let totalDelta = 0;
    
    Object.values(portfolios).forEach(portfolio => {
      const position = portfolio.positions[month]?.[product];
      if (position?.Delta_MT) {
        // Special case for MKP: multiply by 10/6
        if (product === 'NZ-MILK') {
          totalDelta += position.Delta_MT * (10/6);
        } else {
          totalDelta += position.Delta_MT;
        }
      }
    });
    
    return totalDelta;
  };

  // Get months with non-zero positions
  const monthsWithPositions = new Set();
  Object.values(portfolioData).forEach(portfolio => {
    Object.entries(portfolio.positions).forEach(([month, monthPositions]) => {
      // Skip months that start with MAT. (as per 3.0 version)
      if (month.startsWith('MAT.')) return;
      
      const hasNonZeroPosition = allProducts.some(product => {
        if (!monthPositions[product]) return false;
        const deltaMT = monthPositions[product].Delta_MT;
        return deltaMT && deltaMT !== 0;
      });
      if (hasNonZeroPosition) {
        monthsWithPositions.add(month);
      }
    });
  });

  // Sort months by their numeric value
  const sortedMonths = Array.from(monthsWithPositions).sort((a, b) => {
    const valueA = a.startsWith('MAT.') ? getMonthValue(a) : getMonthValue(a.split('.')[0]);
    const valueB = b.startsWith('MAT.') ? getMonthValue(b) : getMonthValue(b.split('.')[0]);
    return valueA - valueB;
  });

  // Calculate product totals for the summary
  const productTotals = {};
  allProducts.forEach(product => {
    let totalDelta = 0;
    sortedMonths.forEach(month => {
      totalDelta += getTotalDeltaMT(portfolioData, month, product);
    });
    productTotals[product] = totalDelta;
  });

  // Calculate combined totals
  const smpTotal = (productTotals['EU-SMP-MA'] || 0) + 
                  (productTotals['NZ-SMP'] || 0) + 
                  (productTotals['US-NFDM'] || 0);

  const btrTotal = (productTotals['EU-BUTTER-MA'] || 0) + 
                  (productTotals['NZ-BUTTER'] || 0) +     
                  ((productTotals['NZ-AMF'] || 0) * 1.22) + 
                  ((productTotals['US-BUTTER'] || 0) * 0.976);

  return (
    <div className="mb-8">
      <div className="px-4 py-3 bg-gradient-to-r from-gray-800 to-gray-700 text-white rounded-t-lg shadow-md">
        <h2 className="text-lg font-semibold flex items-center">
          TOTAL POSITION
        </h2>
      </div>
      <div className="bg-white rounded-b-lg shadow-lg overflow-hidden">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-gray-100">
              <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 uppercase border-b border-gray-200 whitespace-nowrap">Month</th>
              {allProducts.map(product => (
                <th key={product} className="px-3 py-2 text-right text-xs font-semibold text-gray-600 uppercase border-b border-gray-200 whitespace-nowrap">
                  {productNameMap[product] || product}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {/* Month rows */}
            {sortedMonths.map((month, index) => (
              <tr key={month} className={`border-b border-gray-100 ${index % 2 === 0 ? 'bg-white' : 'bg-gray-50'} hover:bg-gray-100`}>
                <td className="px-3 py-2 text-sm font-medium text-gray-900 whitespace-nowrap">
                  {getFormattedMonth(month)}
                </td>
                {allProducts.map(product => {
                  const totalDelta = getTotalDeltaMT(portfolioData, month, product);
                  
                  // Apply background color based on value
                  const bgClass = totalDelta > 0 ? 'bg-blue-50/50' : 
                                  totalDelta < 0 ? 'bg-orange-50/50' : '';
                  
                  return (
                    <td key={product} className={`px-3 py-2 text-right tabular-nums font-medium ${bgClass}`}>
                      {totalDelta !== 0 ? Math.round(totalDelta).toLocaleString() : ''}
                    </td>
                  );
                })}
              </tr>
            ))}

            {/* Total row */}
            <tr className="bg-black text-white font-medium border-t border-gray-300">
              <td className="px-3 py-2 text-sm font-bold">Total</td>
              {allProducts.map(product => {
                const totalDelta = productTotals[product] || 0;
                
                // Text color based on total delta
                const textColor = totalDelta > 0 ? 'text-blue-400' : 
                                 totalDelta < 0 ? 'text-orange-400' : 'text-white';
                
                return (
                  <td key={product} className={`px-3 py-2 text-right font-bold tabular-nums ${textColor}`}>
                    {totalDelta !== 0 ? Math.round(totalDelta).toLocaleString() : '0'}
                  </td>
                );
              })}
            </tr>
            
            {/* Product category totals */}
            <tr className="bg-gradient-to-r from-blue-50 to-blue-100">
              <td colSpan={allProducts.length + 1} className="p-4">
                <div className="grid grid-cols-2 gap-4">
                  <div className="bg-white shadow rounded-lg p-3">
                    <h3 className="text-blue-800 text-sm font-semibold mb-2">SMP Total</h3>
                    <div className="text-2xl font-bold tabular-nums text-gray-900">
                      {Math.round(smpTotal).toLocaleString()}
                    </div>
                  </div>
                  <div className="bg-white shadow rounded-lg p-3">
                    <h3 className="text-blue-800 text-sm font-semibold mb-2">BTR Total</h3>
                    <div className="text-2xl font-bold tabular-nums text-gray-900">
                      {Math.round(btrTotal).toLocaleString()}
                    </div>
                  </div>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
};