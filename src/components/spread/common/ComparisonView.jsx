import React, { useMemo } from 'react';
import { MTMDisplay } from './MTMDisplay';

/**
 * ComparisonView component for comparing two datasets
 * Shows differences between current data and previous data
 */
export const ComparisonView = ({ currentData, previousData, currentDate, previousDate }) => {
  // Compute the summarized comparison data
  const comparisonData = useMemo(() => {
    if (!currentData || !previousData) return null;

    // Calculate total MTM for both datasets
    const currentTotalMTM = Object.values(currentData).reduce((total, portfolio) => total + portfolio.mtm, 0);
    const previousTotalMTM = Object.values(previousData).reduce((total, portfolio) => total + portfolio.mtm, 0);
    const mtmChange = currentTotalMTM - previousTotalMTM;
    const mtmPercentChange = previousTotalMTM !== 0 ? (mtmChange / Math.abs(previousTotalMTM)) * 100 : 0;

    // Calculate book type changes
    const bookComparison = {};
    const allBookTypes = new Set([
      ...Object.keys(currentData),
      ...Object.keys(previousData)
    ]);

    allBookTypes.forEach(book => {
      const currentMTM = currentData[book]?.mtm || 0;
      const previousMTM = previousData[book]?.mtm || 0;
      const change = currentMTM - previousMTM;
      const percentChange = previousMTM !== 0 ? (change / Math.abs(previousMTM)) * 100 : 0;

      bookComparison[book] = {
        current: currentMTM,
        previous: previousMTM,
        change,
        percentChange,
        products: {}
      };

      // Get all products across both timeframes
      const allProducts = new Set([
        ...(currentData[book]?.products || []),
        ...(previousData[book]?.products || [])
      ]);

      // Calculate product-level changes
      allProducts.forEach(product => {
        const currentProductMTM = currentData[book]?.productMtm?.[product] || 0;
        const previousProductMTM = previousData[book]?.productMtm?.[product] || 0;
        const productChange = currentProductMTM - previousProductMTM;
        const productPercentChange = previousProductMTM !== 0 
          ? (productChange / Math.abs(previousProductMTM)) * 100 
          : 0;

        bookComparison[book].products[product] = {
          current: currentProductMTM,
          previous: previousProductMTM,
          change: productChange,
          percentChange: productPercentChange
        };
      });
    });

    return {
      totalMTM: {
        current: currentTotalMTM,
        previous: previousTotalMTM,
        change: mtmChange,
        percentChange: mtmPercentChange
      },
      books: bookComparison
    };
  }, [currentData, previousData]);

  if (!comparisonData) return null;

  // Format date for display
  const formatDate = (date) => {
    if (!date) return 'Unknown Date';
    return date instanceof Date 
      ? date.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
      : date;
  };

  // Helper to render MTM changes with color coding
  const renderChange = (change, percentChange) => {
    const isPositive = change > 0;
    const color = isPositive ? 'text-green-600' : change < 0 ? 'text-red-600' : 'text-gray-500';
    const prefix = isPositive ? '+' : '';
    
    return (
      <div className={`flex items-center ${color} font-medium`}>
        <span className="mr-1">
          {prefix}
          <MTMDisplay value={change} showSign={true} />
        </span>
        <span className="text-xs">
          ({prefix}{percentChange.toFixed(2)}%)
        </span>
      </div>
    );
  };

  // Sort books by absolute change amount
  const sortedBooks = Object.entries(comparisonData.books)
    .sort(([, a], [, b]) => Math.abs(b.change) - Math.abs(a.change));

  return (
    <div className="bg-white rounded-lg shadow-md p-6 mb-6">
      <h2 className="text-xl font-bold text-gray-800 mb-4">Position Change Analysis</h2>
      
      <div className="mb-6 p-4 bg-gray-50 rounded-lg">
        <div className="flex flex-col md:flex-row justify-between mb-4">
          <div>
            <h3 className="text-lg font-semibold">Comparison Period</h3>
            <div className="flex items-center space-x-2 mt-1">
              <span className="text-gray-600">{formatDate(currentDate)} vs {formatDate(previousDate)}</span>
            </div>
          </div>
          
          <div className="mt-4 md:mt-0">
            <h3 className="text-lg font-semibold">Total MTM Change</h3>
            <div className="flex items-center mt-1">
              {renderChange(
                comparisonData.totalMTM.change,
                comparisonData.totalMTM.percentChange
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                Portfolio
              </th>
              <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                Current
              </th>
              <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                Previous
              </th>
              <th scope="col" className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                Change
              </th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {sortedBooks.map(([book, data]) => (
              <React.Fragment key={book}>
                <tr className="bg-gray-50">
                  <td className="px-6 py-3 text-sm font-medium text-gray-900">
                    {book || 'Uncategorized'}
                  </td>
                  <td className="px-6 py-3 text-sm text-right font-medium">
                    <MTMDisplay value={data.current} />
                  </td>
                  <td className="px-6 py-3 text-sm text-right font-medium">
                    <MTMDisplay value={data.previous} />
                  </td>
                  <td className="px-6 py-3 text-sm text-right">
                    {renderChange(data.change, data.percentChange)}
                  </td>
                </tr>
                
                {/* Product rows within each book */}
                {Object.entries(data.products)
                  .sort(([, a], [, b]) => Math.abs(b.change) - Math.abs(a.change))
                  .filter(([, productData]) => Math.abs(productData.change) > 0) // Only show products with changes
                  .map(([product, productData]) => (
                    <tr key={`${book}-${product}`} className="hover:bg-gray-50">
                      <td className="px-6 py-2 text-sm font-normal text-gray-700 pl-10">
                        {product || 'Unknown'}
                      </td>
                      <td className="px-6 py-2 text-sm text-gray-500 text-right">
                        <MTMDisplay value={productData.current} />
                      </td>
                      <td className="px-6 py-2 text-sm text-gray-500 text-right">
                        <MTMDisplay value={productData.previous} />
                      </td>
                      <td className="px-6 py-2 text-sm text-right">
                        {renderChange(productData.change, productData.percentChange)}
                      </td>
                    </tr>
                  ))}
              </React.Fragment>
            ))}
            
            {/* Total row */}
            <tr className="bg-gray-100 font-bold">
              <td className="px-6 py-4 text-sm text-gray-900">Total</td>
              <td className="px-6 py-4 text-sm text-right">
                <MTMDisplay value={comparisonData.totalMTM.current} />
              </td>
              <td className="px-6 py-4 text-sm text-right">
                <MTMDisplay value={comparisonData.totalMTM.previous} />
              </td>
              <td className="px-6 py-4 text-sm text-right">
                {renderChange(
                  comparisonData.totalMTM.change,
                  comparisonData.totalMTM.percentChange
                )}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
  );
};