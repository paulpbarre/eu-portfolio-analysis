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
/**
 * Exchange subsection header component
 */
const ExchangeSubsectionHeader = ({ exchangeName, mtm, productCount }) => {
  const getExchangeColor = (exchange) => {
    switch(exchange) {
      case 'CMEVOL': return 'from-blue-500 to-blue-600';
      case 'SGXVOL': return 'from-red-500 to-red-600';
      case 'EEXVOL': return 'from-green-500 to-green-600';
      default: return 'from-gray-500 to-gray-600';
    }
  };

  return (
    <div className="flex items-center mb-4 p-3 bg-gradient-to-r from-gray-100 to-white rounded-lg border border-gray-300">
      <div className={`w-1 h-6 rounded bg-gradient-to-b ${getExchangeColor(exchangeName)} mr-3`}></div>
      <h3 className="text-md font-semibold text-gray-800 flex items-center">
        {exchangeName}
      </h3>
      <div className="ml-3">
        <MTMDisplay value={mtm} fontSize="text-sm" />
      </div>
      <span className="ml-2 text-xs text-gray-500">({productCount} products)</span>
    </div>
  );
};

/**
 * VOL Books section with exchange grouping
 */
const VolBooksSection = ({ portfolios }) => {
  // Function to determine exchange based on product name
  const getExchangeGroup = (product) => {
    if (product.startsWith('US-')) return 'CMEVOL';
    if (product.startsWith('NZ-')) return 'SGXVOL';
    if (product.startsWith('EU-')) return 'EEXVOL';
    return 'OTHER';
  };

  // Group all products by exchange across all portfolios
  const exchangeGroups = {};
  
  portfolios.forEach(([name, data]) => {
    data.products.forEach(product => {
      const exchange = getExchangeGroup(product);
      if (!exchangeGroups[exchange]) {
        exchangeGroups[exchange] = [];
      }
      exchangeGroups[exchange].push({ name, product, data });
    });
  });

  // Calculate MTM for each exchange group
  const exchangeMTMs = {};
  Object.keys(exchangeGroups).forEach(exchange => {
    exchangeMTMs[exchange] = exchangeGroups[exchange].reduce((total, { data, product }) => {
      return total + (data.productMtm[product] || 0);
    }, 0);
  });

  // Order exchanges: CMEVOL, SGXVOL, EEXVOL, OTHER
  const exchangeOrder = ['CMEVOL', 'SGXVOL', 'EEXVOL', 'OTHER'];
  const orderedExchanges = exchangeOrder.filter(exchange => exchangeGroups[exchange]);

  return (
    <div className="space-y-6">
      {orderedExchanges.map(exchange => (
        <div key={exchange} className="exchange-section">
          <ExchangeSubsectionHeader 
            exchangeName={exchange}
            mtm={exchangeMTMs[exchange]}
            productCount={exchangeGroups[exchange].length}
          />
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 ml-4">
            {exchangeGroups[exchange].map(({ name, product, data }) => (
              <VolTable 
                key={`${name}-${product}`}
                name={name}
                product={product}
                data={data}
              />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
};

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
        const bookTypeMTM = portfolios.reduce((total, [name, data]) => {
          // Debug logging for EXCHANGE portfolios
          if (portfolioType === 'EXCHANGE') {
            console.log(`EXCHANGE Portfolio: ${name}, MTM: ${data.mtm}`);
          }
          return total + data.mtm;
        }, 0);
        
        // Debug total for EXCHANGE
        if (portfolioType === 'EXCHANGE') {
          console.log(`Total EXCHANGE MTM: ${bookTypeMTM}`);
          console.log(`Expected: $1,556,543, Actual: $${bookTypeMTM.toLocaleString()}, Difference: $${(1556543 - bookTypeMTM).toLocaleString()}`);
        }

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
                  <VolBooksSection portfolios={portfolios} />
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