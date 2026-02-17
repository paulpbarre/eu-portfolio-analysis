import React, { useState, useEffect, Component } from 'react';
import VolatilityDashboard from './components/VolatilityDashboard';
import EnhancedDashboard from './components/EnhancedDashboard';

// Error boundary to catch and display errors
class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('Error caught by boundary:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-8 bg-red-50 text-red-800">
          <h1 className="text-xl font-bold mb-4">Something went wrong</h1>
          <pre className="bg-red-100 p-4 rounded overflow-auto">
            {this.state.error?.toString()}
          </pre>
        </div>
      );
    }
    return this.props.children;
  }
}
import AdvancedRiskPanel from './components/AdvancedRiskPanel';
import StressTestingPanel from './components/StressTestingPanel';
import VolatilityForecastPanel from './components/VolatilityForecastPanel';
import HedgingRecommendations from './components/HedgingRecommendations';
import PositionBuilder from './components/PositionBuilder';
import VolatilitySurface3D from './components/VolatilitySurface3D';
import CrossProductCorrelation from './components/CrossProductCorrelation';

function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [positions, setPositions] = useState([]);
  const [products, setProducts] = useState([]);
  const [selectedProduct, setSelectedProduct] = useState('');
  const [greekProfile, setGreekProfile] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [manifestUpdateTrigger, setManifestUpdateTrigger] = useState(0);
  const [dashboardPreloaded, setDashboardPreloaded] = useState(false);
  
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
    const allowedTabs = ['dashboard'];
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
  // Function to refresh manifest by calling the API
  const refreshManifest = async () => {
    try {
      setIsRefreshing(true);
      
      // Show loading message
      const loadingMessage = document.createElement('div');
      loadingMessage.className = 'fixed bottom-4 right-4 bg-blue-100 border-l-4 border-blue-500 text-blue-700 p-4 rounded shadow-lg z-50';
      loadingMessage.innerHTML = `
        <div class="flex items-center">
          <div class="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600 mr-3"></div>
          <div>
            <p class="font-bold">Updating file list...</p>
            <p class="text-sm">Scanning directory for changes</p>
          </div>
        </div>
      `;
      document.body.appendChild(loadingMessage);
      
      // Call the API to update manifest
      const response = await fetch('/api/update-manifest', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        }
      });
      
      const result = await response.json();
      
      // Remove loading message
      if (document.body.contains(loadingMessage)) {
        document.body.removeChild(loadingMessage);
      }
      
      if (result.success) {
        // Trigger re-fetch in child components
        setManifestUpdateTrigger(prev => prev + 1);
        
        // Show success message
        const successMessage = document.createElement('div');
        successMessage.className = 'fixed bottom-4 right-4 bg-green-100 border-l-4 border-green-500 text-green-700 p-4 rounded shadow-lg z-50';
        successMessage.innerHTML = `
          <div class="flex items-center">
            <div class="py-1 mr-2">✓</div>
            <div>
              <p class="font-bold">File list updated successfully</p>
              <p class="text-sm">Found changes in the directory</p>
            </div>
          </div>
        `;
        document.body.appendChild(successMessage);
        
        setTimeout(() => {
          if (document.body.contains(successMessage)) {
            document.body.removeChild(successMessage);
          }
        }, 3000);
      } else {
        throw new Error(result.error || 'Failed to update manifest');
      }
      
    } catch (error) {
      console.error('Error refreshing manifest:', error);
      
      // Remove any existing messages
      document.querySelectorAll('.fixed.bottom-4.right-4').forEach(el => {
        if (document.body.contains(el)) {
          document.body.removeChild(el);
        }
      });
      
      // Show error with fallback instructions
      const errorMessage = document.createElement('div');
      errorMessage.className = 'fixed bottom-4 right-4 bg-yellow-50 border-l-4 border-yellow-400 text-yellow-800 p-4 rounded shadow-lg z-50 max-w-sm';
      errorMessage.innerHTML = `
        <div class="space-y-2">
          <div class="flex items-center">
            <div class="py-1 mr-2">⚠️</div>
            <p class="font-bold">Auto-update failed</p>
          </div>
          <p class="text-sm">Please run manually:</p>
          <div class="bg-gray-800 text-green-400 p-2 rounded text-xs font-mono">
            node scripts/auto-update-positions.cjs
          </div>
          <button onclick="this.closest('div').remove()" class="text-yellow-600 hover:text-yellow-800 text-sm underline">
            Close
          </button>
        </div>
      `;
      document.body.appendChild(errorMessage);
      
      setTimeout(() => {
        if (document.body.contains(errorMessage)) {
          document.body.removeChild(errorMessage);
        }
      }, 8000);
    } finally {
      setIsRefreshing(false);
    }
  };
  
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
    <ErrorBoundary>
    <div className="min-h-screen bg-gray-100">
      {/* Navigation Header */}
      <nav className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex">
              <div className="flex-shrink-0 flex items-center">
                <h1 className="text-xl font-bold text-gray-900">EU Portfolio Analysis</h1>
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
              </div>
            </div>
            {/* Refresh Files button in the top ribbon */}
            <div className="flex items-center">
              <button
                onClick={refreshManifest}
                disabled={isRefreshing}
                className="bg-green-600 hover:bg-green-700 disabled:bg-gray-400 text-white px-4 py-2 rounded flex items-center text-sm font-medium transition-colors"
              >
                {isRefreshing ? (
                  <>
                    <svg className="animate-spin h-4 w-4 mr-2" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                    </svg>
                    Refreshing...
                  </>
                ) : (
                  <>
                    <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 mr-2" viewBox="0 0 20 20" fill="currentColor">
                      <path fillRule="evenodd" d="M4 2a1 1 0 011 1v2.101a7.002 7.002 0 0111.601 2.566 1 1 0 11-1.885.666A5.002 5.002 0 005.999 7H9a1 1 0 010 2H4a1 1 0 01-1-1V3a1 1 0 011-1zm.008 9.057a1 1 0 011.276.61A5.002 5.002 0 0014.001 13H11a1 1 0 110-2h5a1 1 0 011 1v5a1 1 0 11-2 0v-2.101a7.002 7.002 0 01-11.601-2.566 1 1 0 01.61-1.276z" clipRule="evenodd" />
                    </svg>
                    Refresh Files
                  </>
                )}
              </button>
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
              manifestUpdateTrigger={manifestUpdateTrigger}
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
          
          {/* Empty state message when no positions are loaded */}
          {activeTab !== 'dashboard' && positions.length === 0 && (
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
            <p>EU Portfolio Analysis — Powered by Claude 3.7</p>
            <p className="mt-1">Advanced volatility and risk analysis system with ML capabilities</p>
          </div>
        </div>
      </footer>
    </div>
    </ErrorBoundary>
  );
}

export default App;