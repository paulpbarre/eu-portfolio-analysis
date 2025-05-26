import React, { useMemo } from 'react';
import { MTMDisplay, PnLDisplay } from '../common/MTMDisplay';
import { productNameMap } from '../../../utils/spread/constants';
import { getFormattedMonth, getMonthValue } from '../../../utils/spread/formatters';

/**
 * VOL Table component for volatility portfolios
 */
export const VolTable = ({ name, product, data }) => {
  if (!data || !data.positions || !data.products || !product) {
    return null;
  }

  // Filter months with active positions for this product
  const activeMonths = useMemo(() => {
    return Object.keys(data.positions).filter(month => {
      const position = data.positions[month][product];
      if (!position) return false;
      
      // Include a month only if it has non-zero greeks or Delta_inlots
      // For settled months like Jan 25 with no position, this will exclude them
      return [
        position.Delta_inlots,
        position.gamma,
        position.vega,
        position.theta
      ].some(val => val && !isNaN(val) && val !== 0);
    });
  }, [data.positions, product]);

  // Sort months by their numeric value
  const sortedMonths = useMemo(() => {
    return activeMonths.sort((a, b) => {
      const valueA = a.startsWith('MAT.') ? getMonthValue(a) : getMonthValue(a.split('.')[0]);
      const valueB = b.startsWith('MAT.') ? getMonthValue(b) : getMonthValue(b.split('.')[0]);
      return valueA - valueB;
    });
  }, [activeMonths]);

  // Calculate totals
  const totals = useMemo(() => {
    return Object.values(data.positions).reduce((acc, monthPositions) => {
      const position = monthPositions[product];
      if (!position) return acc;
      
      acc.delta += parseFloat(position.Delta_inlots) || 0;
      acc.gamma += parseFloat(position.gamma) || 0;
      acc.vega += parseFloat(position.vega) || 0;
      acc.theta += parseFloat(position.theta) || 0;
      acc.mtm += parseFloat(position.pnl) || 0;
      
      return acc;
    }, { delta: 0, gamma: 0, vega: 0, theta: 0, mtm: 0 });
  }, [data.positions, product]);

  // Check if there are any active months for this product
  if (sortedMonths.length === 0) {
    return null; // Don't render this product table if there are no active months
  }

  // Standard VOL table for all products (including EEX BTR)
  return (
    <div className="bg-white rounded-lg shadow-lg break-inside-avoid overflow-hidden">
      <div className="px-4 py-3 bg-gradient-to-r from-gray-50 to-white border-b border-gray-200">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <h2 className="text-lg font-bold text-gray-900">{`${name} - ${productNameMap[product] || product}`}</h2>
            <div className="text-sm">
              <MTMDisplay value={data.productMtm[product] || 0} showPlusSign={true} />
            </div>
          </div>
        </div>
      </div>
      
      <div className="px-2 pt-2 pb-1">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="bg-gray-100">
              <th className="px-3 py-2 text-left text-xs font-semibold text-gray-600 uppercase border-b border-gray-200 align-middle whitespace-nowrap">Month</th>
              <th className="px-3 py-2 text-right text-xs font-semibold text-gray-600 uppercase border-b border-gray-200 align-middle whitespace-nowrap">Delta</th>
              <th className="px-3 py-2 text-right text-xs font-semibold text-gray-600 uppercase border-b border-gray-200 align-middle whitespace-nowrap">Gamma</th>
              <th className="px-3 py-2 text-right text-xs font-semibold text-gray-600 uppercase border-b border-gray-200 align-middle whitespace-nowrap">Vega</th>
              <th className="px-3 py-2 text-right text-xs font-semibold text-gray-600 uppercase border-b border-gray-200 align-middle whitespace-nowrap">Theta</th>
              <th className="px-3 py-2 text-right text-xs font-semibold text-gray-600 uppercase border-b border-gray-200 align-middle whitespace-nowrap">MTM</th>
            </tr>
          </thead>
          <tbody>
            {sortedMonths.map((month, index) => {
              const position = data.positions[month][product];
              if (!position) return null;

              // Determine row background based on month (alternating rows)
              const rowBg = index % 2 === 0 ? 'bg-white' : 'bg-gray-50';
              
              // Determine cell backgrounds based on values
              const getDeltaBg = (value) => {
                if (!value || value === 0) return '';
                return value > 0 ? 'bg-blue-50' : 'bg-orange-50';
              };
              
              const getGreekBg = (value) => {
                if (!value || Math.abs(value) < 0.0001) return '';
                return Math.abs(value) > 1 ? 'bg-gray-100' : '';
              };
              
              // Format values with appropriate precision
              const formatDelta = (value) => value?.toFixed(2) || '';
              const formatGamma = (value) => value?.toFixed(4) || '';
              const formatVega = (value) => value?.toFixed(2) || '';
              const formatTheta = (value) => value?.toFixed(2) || '';

              return (
                <tr key={month} className={`border-b border-gray-100 ${rowBg} hover:bg-gray-100`}>
                  <td className="px-3 py-2 text-sm font-medium text-gray-900 align-middle whitespace-nowrap">
                    {getFormattedMonth(month)}
                  </td>
                  <td className={`px-3 py-2 text-right font-medium tabular-nums align-middle ${getDeltaBg(position.Delta_inlots)}`}>
                    {formatDelta(position.Delta_inlots)}
                  </td>
                  <td className={`px-3 py-2 text-right text-gray-700 tabular-nums align-middle ${getGreekBg(position.gamma)}`}>
                    {formatGamma(position.gamma)}
                  </td>
                  <td className={`px-3 py-2 text-right text-gray-700 tabular-nums align-middle ${getGreekBg(position.vega)}`}>
                    {formatVega(position.vega)}
                  </td>
                  <td className={`px-3 py-2 text-right text-gray-700 tabular-nums align-middle ${getGreekBg(position.theta)}`}>
                    {formatTheta(position.theta)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums align-middle">
                    <PnLDisplay value={position.pnl} fontSize="text-sm font-medium" />
                  </td>
                </tr>
              );
            })}
            <tr className="bg-gray-700 text-white font-semibold border-t border-gray-300">
              <td className="px-3 py-2 text-sm font-bold align-middle">Total</td>
              <td className={`px-3 py-2 text-right tabular-nums align-middle ${totals.delta > 0 ? 'bg-blue-600' : totals.delta < 0 ? 'bg-orange-600' : ''}`}>
                {totals.delta !== 0 ? totals.delta.toFixed(2) : '0.00'}
              </td>
              <td className="px-3 py-2 text-right tabular-nums align-middle">
                {totals.gamma !== 0 ? totals.gamma.toFixed(4) : '0.0000'}
              </td>
              <td className="px-3 py-2 text-right tabular-nums align-middle">
                {totals.vega !== 0 ? totals.vega.toFixed(2) : '0.00'}
              </td>
              <td className="px-3 py-2 text-right tabular-nums align-middle">
                {totals.theta !== 0 ? totals.theta.toFixed(2) : '0.00'}
              </td>
              <td className="px-3 py-2 text-right tabular-nums align-middle">
                {totals.mtm >= 0 ? 
                  <span className="bg-green-600 px-2 py-1 rounded text-white font-bold">
                    ${Math.abs(Math.round(totals.mtm)).toLocaleString()}
                  </span> : 
                  <span className="bg-red-600 px-2 py-1 rounded text-white font-bold">
                    -${Math.abs(Math.round(totals.mtm)).toLocaleString()}
                  </span>
                }
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
};