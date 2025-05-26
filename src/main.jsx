import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import './index.css'

// Mock file system API for loading CSV files
window.fs = {
  readFile: (path, options) => {
    return new Promise((resolve, reject) => {
      // Parse the file name from the path
      const fileName = path.split('/').pop();
      
      if (path.includes('positions_') || path.includes('Position_and_PnL_Report')) {
        // Try to load the exact file if it exists
        fetch(`/data/daily/${fileName}`)
          .then(response => {
            if (!response.ok) {
              // If specific file not found, use default Position_and_PnL_Report.csv
              return fetch('/data/daily/Position_and_PnL_Report.csv');
            }
            return response;
          })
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