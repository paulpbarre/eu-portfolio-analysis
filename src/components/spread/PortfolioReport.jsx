import React from 'react';
import { getNormalizedPortfolioType } from '../../utils/spread/formatters';
import { MTMDisplay } from './common/MTMDisplay';
import { RegularTable } from './tables/RegularTable';
import { VolTable } from './tables/VolTable';

/**
 * Portfolio type header component
 */
const PortfolioTypeHeader = ({ title, mtm }) => (
  <div className="flex items-center gap-2 mt-6 mb-1">
    <h2 className="text-lg font-semibold text-gray-800 inline-flex items-center border-b-2 border-gray-300 pb-1">
      {title} Books
    </h2>
    <MTMDisplay value={mtm} fontSize="text-md" />
  </div>
);

/**
 * Main portfolio report component
 */
export const PortfolioReport = ({ portfolioData }) => {
  // Define portfolio types in the order they should appear
  const portfolioTypes = ['DIRECTIONAL', 'VOL', 'CALENDAR', 'PRODUCT', 'EXCHANGE', ''];

  // Determine if we should add a page break between sections
  const shouldAddPageBreak = (index, portfolioTypes, portfolioData) => {
    return index < portfolioTypes
      .filter(type => Object.entries(portfolioData)
        .some(([name]) => getNormalizedPortfolioType(name) === type)
      ).length - 1;
  };

  return (
    <>
      {portfolioTypes.map((portfolioType, index) => {
        // Filter portfolios by type
        const portfolios = Object.entries(portfolioData)
          .filter(([name]) => getNormalizedPortfolioType(name) === portfolioType);

        if (portfolios.length === 0) return null;

        // Calculate total MTM for this book type
        const bookTypeMTM = portfolios.reduce((total, [_, data]) => total + data.mtm, 0);

        return (
          <div key={portfolioType} className="mb-8">
            {portfolioType && (
              <PortfolioTypeHeader 
                title={portfolioType} 
                mtm={bookTypeMTM}
              />
            )}
            
            {/* Ensure tables are rendered right after the header without extra padding */}
            <div className="mt-2">
              {portfolioType === 'VOL' ? (
                <div className="grid grid-cols-2 gap-4">
                  {portfolios.map(([name, data]) => (
                    <div key={name} className="space-y-4">
                      {data.products.map(product => (
                        <VolTable 
                          key={`${name}-${product}`}
                          name={name}
                          product={product}
                          data={data}
                        />
                      ))}
                    </div>
                  ))}
                </div>
              ) : (
                <div className={`grid ${portfolioType === 'DIRECTIONAL' ? 'grid-cols-1' : 'grid-cols-2'} gap-4`}>
                  {portfolios.map(([name, data]) => (
                    <div key={name} className={portfolioType === 'DIRECTIONAL' ? 'col-span-1' : ''}>
                      <RegularTable 
                        name={name}
                        data={data}
                        showNotional={['PRODUCT', 'EXCHANGE'].includes(portfolioType)}
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
            
            {shouldAddPageBreak(index, portfolioTypes, portfolioData) && (
              <div className="pagebreak" />
            )}
          </div>
        );
      })}
    </>
  );
};