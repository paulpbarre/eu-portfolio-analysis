import React from 'react';
import { getNormalizedPortfolioType } from '../../utils/spread/formatters';
import { MTMDisplay } from './common/MTMDisplay';
import { RegularTable } from './tables/RegularTable';
import { VolTable } from './tables/VolTable';

/**
 * Portfolio type header component with enhanced styling
 */
const PortfolioTypeHeader = ({ title, mtm }) => {
  // Determine color accent based on portfolio type
  const getAccentColor = (type) => {
    switch(type) {
      case 'DIRECTIONAL': return 'from-blue-500 to-blue-600';
      case 'VOL': return 'from-purple-500 to-purple-600';
      case 'CALENDAR': return 'from-indigo-500 to-indigo-600';
      case 'PRODUCT': return 'from-green-500 to-green-600';
      case 'EXCHANGE': return 'from-teal-500 to-teal-600';
      default: return 'from-gray-500 to-gray-600';
    }
  };

  return (
    <div className="flex items-center">
      <div className={`w-1.5 h-7 rounded bg-gradient-to-b ${getAccentColor(title)} mr-2`}></div>
      <h2 className="text-lg font-semibold text-gray-800 flex items-center">
        {title} Books
      </h2>
      <div className="ml-3">
        <MTMDisplay value={mtm} fontSize="text-md" />
      </div>
    </div>
  );
};

/**
 * Section container with visual separation
 */
const SectionContainer = ({ children, portfolioType }) => {
  // Get background color based on portfolio type for subtle differentiation
  const getBgColor = (type) => {
    switch(type) {
      case 'DIRECTIONAL': return 'bg-blue-50/30';
      case 'VOL': return 'bg-purple-50/30';
      case 'CALENDAR': return 'bg-indigo-50/30';
      case 'PRODUCT': return 'bg-green-50/30';
      case 'EXCHANGE': return 'bg-teal-50/30';
      default: return 'bg-gray-50/30';
    }
  };

  return (
    <div className={`portfolio-section mb-8 p-4 rounded-lg ${getBgColor(portfolioType)} border border-gray-200`}>
      {children}
    </div>
  );
};

/**
 * Main portfolio report component
 */
export const PortfolioReport = ({ portfolioData, comparisonData = null, isComparing = false }) => {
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
          <div key={portfolioType}>
            <SectionContainer portfolioType={portfolioType}>
              {portfolioType && (
                <PortfolioTypeHeader 
                  title={portfolioType} 
                  mtm={bookTypeMTM}
                />
              )}
              
              {/* Ensure tables are rendered right after the header with consistent spacing */}
              <div className="mt-4">
                {portfolioType === 'VOL' ? (
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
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
                  <div className={`grid ${portfolioType === 'DIRECTIONAL' ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-2'} gap-4`}>
                    {portfolios.map(([name, data]) => (
                      <div key={name} className={portfolioType === 'DIRECTIONAL' ? 'col-span-1' : ''}>
                        <RegularTable 
                          name={name}
                          data={data}
                          showNotional={['PRODUCT', 'EXCHANGE'].includes(portfolioType)}
                          comparisonData={comparisonData?.[name]}
                          isComparing={isComparing}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </SectionContainer>
            
            {shouldAddPageBreak(index, portfolioTypes, portfolioData) && (
              <div className="pagebreak" />
            )}
          </div>
        );
      })}
      
      {/* Print footer with page number */}
      <div className="print-footer">
        Page <span className="pageNumber"></span>
      </div>
    </>
  );
};