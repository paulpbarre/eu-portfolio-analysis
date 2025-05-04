import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'

// Mock file system API for loading CSV files
window.fs = {
  readFile: (path, options) => {
    return new Promise((resolve, reject) => {
      // For now, return empty data
      if (path.includes('positions_')) {
        // Return mock position data
        fetch('/data/daily/positions_2025-01-31.csv')
          .then(response => response.text())
          .then(data => resolve(data))
          .catch(err => reject(err));
      } else if (path === 'market_data.json') {
        // Return mock market data
        resolve(JSON.stringify({
          spot: 100,
          interest_rate: 0.05,
          dividend_yield: 0.02,
          vol: 0.2
        }));
      } else {
        reject(new Error(`File not found: ${path}`));
      }
    });
  }
};

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)