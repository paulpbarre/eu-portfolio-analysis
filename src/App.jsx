import React, { useState, useEffect } from 'react';
import VolatilityDashboard from './components/VolatilityDashboard';
import EnhancedDashboard from './components/EnhancedDashboard';
import AdvancedRiskPanel from './components/AdvancedRiskPanel';
import StressTestingPanel from './components/StressTestingPanel';
import VolatilityForecastPanel from './components/VolatilityForecastPanel';
import HedgingRecommendations from './components/HedgingRecommendations';
import PositionBuilder from './components/PositionBuilder';
import VolatilitySurface3D from './components/VolatilitySurface3D';
import CrossProductCorrelation from './components/CrossProductCorrelation';
import SpreadPosition from './components/spread/SpreadPosition';

function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [positions, setPositions] = useState([]);
  const [products, setProducts] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState('');
  const [greekProfile, setGreekProfile] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  
  // When positions change, update products list and selected product
  useEffect(() => {
    if (positions.length > 0) {
      // Extract unique products
      const uniqueProducts = Array.from(new Set(positions.map(pos => pos.product_name))).filter(Boolean);
      setProducts(uniqueProducts);
      
      // Set default selected product if none selected
      if (!selectedProduct && uniqueProducts.length > 0) {
        setSelectedProduct(uniqueProducts[0]);
      }
      
      // Calculate greek profile for selected product
      updateGreekProfile();
    }
  }, [positions, selectedProduct]);
  
  // Redirect to visible tabs if an invisible tab is accessed
  useEffect(() => {
    const allowedTabs = ['dashboard', 'spread'];
    if (!allowedTabs.includes(activeTab)) {
      setActiveTab('dashboard');
    }
  }, [activeTab]);
  
  // Update greek profile for selected product
  const updateGreekProfile = () => {
    if (!selectedProduct || positions.length === 0) {
      setGreekProfile(null);
      return;
    }
    
    // Filter positions for selected product
    const productPositions = positions.filter(pos => pos.product_name === selectedProduct);
    
    // Calculate greek profile
    const profile = {
      delta: 0,
      gamma: 0,
      vega: 0,
      theta: 0
    };
    
    productPositions.forEach(pos => {
      profile.delta += pos.Delta_inlots || 0;
      profile.gamma += pos.gamma || 0;
      profile.vega += pos.vega || 0;
      profile.theta += pos.theta || 0;
    });
    
    setGreekProfile(profile);
  };
  
  // Handle data loaded from VolatilityDashboard
  const handleDataLoaded = (loadedPositions) => {
    console.log('Data loaded in App.jsx:', loadedPositions);
    
    if (loadedPositions && loadedPositions.length > 0) {
      setPositions(loadedPositions);
      
      // Log loaded positions for debugging
      console.log('Positions loaded:', loadedPositions.length);
      console.log('Sample position:', loadedPositions[0]);
      
      // Generate sample empty positions if none were found that match filter criteria
      if (loadedPositions.length === 0) {
        console.warn('No positions found matching filter criteria, generating sample data');
        
        // Generate some sample positions with options
        const samplePositions = generateSamplePositions();
        setPositions(samplePositions);
      }
    } else {
      console.error('No positions loaded from VolatilityDashboard');
    }
  };
  
  // Helper function to generate sample positions if data is missing
  const generateSamplePositions = () => {
    return [
      {
        product_name: 'SAMPLE-PRODUCT',
        portfolio: 'SAMPLE',
        subportfolio: 'VOL',
        strike: 100,
        derivative_type: 'VANILLA_CALL',
        current_premium: 5.25,
        maturity_date: '31/12/2025',
        underlying_price: 100,
        Delta_inlots: 0.6,
        gamma: 0.03,
        vega: 25,
        theta: -0.5,
        active_lots: 10
      },
      {
        product_name: 'SAMPLE-PRODUCT',
        portfolio: 'SAMPLE',
        subportfolio: 'VOL',
        strike: 90,
        derivative_type: 'VANILLA_PUT',
        current_premium: 3.75,
        maturity_date: '31/12/2025',
        underlying_price: 100,
        Delta_inlots: -0.4,
        gamma: 0.02,
        vega: 20,
        theta: -0.3,
        active_lots: 5
      }
    ];
  };
  
  // Handle product change
  const handleProductChange = (product) => {
    setSelectedProduct(product);
  };
  
  return (
    <div className="min-h-screen bg-gray-100">
      {/* Navigation Header */}
      <nav className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex">
              <div className="flex-shrink-0 flex items-center">
                <h1 className="text-xl font-bold text-gray-900">PROP Portfolio Analysis</h1>
              </div>
              <div className="hidden sm:ml-6 sm:flex sm:space-x-8">
                <button 
                  onClick={() => setActiveTab('dashboard')}
                  className={`${
                    activeTab === 'dashboard' ? 
                    'border-blue-500 text-gray-900' : 
                    'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
                  } inline-flex items-center px-1 pt-1 border-b-2 text-sm font-medium`}
                >
                  Option Position
                </button>
                <button 
                  onClick={() => setActiveTab('spread')}
                  className={`${
                    activeTab === 'spread' ? 
                    'border-blue-500 text-gray-900' : 
                    'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700'
                  } inline-flex items-center px-1 pt-1 border-b-2 text-sm font-medium`}
                >
                  Spread Position
                </button>
              </div>
            </div>
          </div>
        </div>
      </nav>
      
      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="space-y-6">
{/* Debug info removed to save space */}
          
          {/* Enhanced Dashboard (Better organization) */}
          {activeTab === 'dashboard' && (
            <EnhancedDashboard 
              onDataLoaded={handleDataLoaded} 
              selectedFile={selectedFile}
            />
          )}
          
          {/* Risk Analysis */}
          {activeTab === 'risk' && positions.length > 0 && (
            <div className="space-y-6">
              <AdvancedRiskPanel 
                greekProfile={greekProfile || {delta: 0, gamma: 0, vega: 0, theta: 0}} 
                positions={positions.filter(pos => pos.product_name === selectedProduct)} 
              />
              <StressTestingPanel 
                greekProfile={greekProfile || {delta: 0, gamma: 0, vega: 0, theta: 0}} 
                positions={positions.filter(pos => pos.product_name === selectedProduct)} 
              />
            </div>
          )}
          
          {/* ML Forecasting */}
          {activeTab === 'forecast' && positions.length > 0 && (
            <VolatilityForecastPanel 
              greekProfile={greekProfile || {delta: 0, gamma: 0, vega: 0, theta: 0}} 
              selectedProduct={selectedProduct} 
            />
          )}
          
          {/* Hedging */}
          {activeTab === 'hedging' && positions.length > 0 && (
            <HedgingRecommendations 
              greekProfile={greekProfile || {delta: 0, gamma: 0, vega: 0, theta: 0}} 
              positions={positions.filter(pos => pos.product_name === selectedProduct)} 
            />
          )}
          
          {/* Correlation Analysis */}
          {activeTab === 'correlation' && positions.length > 0 && (
            <CrossProductCorrelation positions={positions} />
          )}
          
          {/* Volatility Surface */}
          {activeTab === 'volatility' && positions.length > 0 && (
            <VolatilitySurface3D 
              positions={positions.filter(pos => pos.product_name === selectedProduct)} 
              selectedProduct={selectedProduct} 
            />
          )}
          
          {/* Position Builder */}
          {activeTab === 'builder' && positions.length > 0 && (
            <PositionBuilder 
              positions={positions.filter(pos => pos.product_name === selectedProduct)} 
              selectedProduct={selectedProduct} 
            />
          )}
          
          {/* Spread Position */}
          {activeTab === 'spread' && (
            <SpreadPosition 
              onDataLoaded={handleDataLoaded}
              onFileSelected={setSelectedFile}
            />
          )}
          
          {/* Empty state message when no positions are loaded */}
          {activeTab !== 'dashboard' && activeTab !== 'spread' && positions.length === 0 && (
            <div className="text-center py-12 bg-white rounded-lg shadow">
              <h3 className="text-lg font-medium text-gray-900">No position data available</h3>
              <p className="mt-2 text-sm text-gray-500">
                Please go to the Dashboard tab first to load position data.
              </p>
              <button
                onClick={() => setActiveTab('dashboard')}
                className="mt-4 px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700"
              >
                Go to Dashboard
              </button>
            </div>
          )}
        </div>
      </main>
      
      {/* Footer */}
      <footer className="bg-white border-t border-gray-200 mt-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="text-center text-sm text-gray-500">
            <p>PROP Portfolio Analysis — Powered by Claude 3.7</p>
            <p className="mt-1">Advanced volatility and risk analysis system with ML capabilities</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default App;