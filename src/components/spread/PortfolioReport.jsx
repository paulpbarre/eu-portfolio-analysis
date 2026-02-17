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
                name={data.subportfolioName || name}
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

/**
 * Parent Portfolio Header (EU-BUTTER or EU-SMP)
 */
const ParentPortfolioHeader = ({ portfolioName, mtm }) => {
  return (
    <div className="mb-6 pb-4 border-b-2 border-gray-300">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-900">{portfolioName} Portfolio</h1>
        <MTMDisplay value={mtm} fontSize="text-lg" />
      </div>
    </div>
  );
};

export const PortfolioReport = ({ portfolioData, comparisonData = null, isComparing = false }) => {
  // Define portfolio types in the order they should appear
  const portfolioTypes = ['DIRECTIONAL', 'VOL', 'CALENDAR', 'PRODUCT', 'EXCHANGE', ''];

  // Group subportfolios by parent portfolio
  const groupByParentPortfolio = () => {
    const groups = {
      'EU-BUTTER': {},
      'EU-SMP': {}
    };

    Object.entries(portfolioData).forEach(([subportfolio, data]) => {
      const parent = data.parentPortfolio || 'EU-BUTTER'; // Default if not set
      if (groups[parent]) {
        groups[parent][subportfolio] = data;
      }
    });

    return groups;
  };

  const portfolioGroups = groupByParentPortfolio();

  // Render a single parent portfolio section
  const renderParentPortfolioSection = (parentName, subportfolios) => {
    if (Object.keys(subportfolios).length === 0) return null;

    // Calculate total MTM for this parent portfolio
    const totalMTM = Object.values(subportfolios).reduce((total, data) => total + data.mtm, 0);

    // Get all portfolios and separate VOL from others
    const allPortfolios = Object.entries(subportfolios);
    const volPortfolios = allPortfolios.filter(([name, data]) =>
      getNormalizedPortfolioType(data.subportfolioName || name) === 'VOL'
    );
    const regularPortfolios = allPortfolios.filter(([name, data]) =>
      getNormalizedPortfolioType(data.subportfolioName || name) !== 'VOL'
    );

    return (
      <div key={parentName} className="mb-12">
        <ParentPortfolioHeader portfolioName={parentName} mtm={totalMTM} />

        {/* Display all cards in a grid without book type headers */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {/* Regular portfolios (DIRECTION, EXCHANGESPREAD, etc.) */}
          {regularPortfolios.map(([name, data]) => {
            const portfolioType = getNormalizedPortfolioType(data.subportfolioName || name);
            return (
              <div key={name}>
                <RegularTable
                  name={data.subportfolioName || name}
                  data={data}
                  showNotional={['PRODUCT', 'EXCHANGE'].includes(portfolioType)}
                  comparisonData={comparisonData?.[name]}
                  isComparing={isComparing}
                />
              </div>
            );
          })}

          {/* VOL portfolios (VOLATILITY) */}
          {volPortfolios.map(([name, data]) => {
            // Convert Set to Array if needed
            const productsArray = Array.isArray(data.products) ? data.products : Array.from(data.products);
            return (
              <div key={name}>
                <VolTable
                  name={data.subportfolioName || name}
                  product={productsArray[0]}
                  data={data}
                />
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <>
      {renderParentPortfolioSection('EU-BUTTER', portfolioGroups['EU-BUTTER'])}
      <div className="pagebreak" />
      {renderParentPortfolioSection('EU-SMP', portfolioGroups['EU-SMP'])}

      {/* Print footer with page number */}
      <div className="print-footer">
        Page <span className="pageNumber"></span>
      </div>
    </>
  );
};