import React, { useState, useEffect } from 'react';
import { processPositionData } from '../../utils/spread/dataProcessor';
import { format } from 'date-fns';
import Papa from 'papaparse';
import html2pdf from 'html2pdf.js';
import { PortfolioReport } from './PortfolioReport';
import { TotalPosition } from './TotalPosition';
import { MTMDisplay } from './common/MTMDisplay';

/**
 * SpreadPosition component integrating the portfolio-analysis functionality
 */
const SpreadPosition = ({ onDataLoaded }) => {
  const [portfolioData, setPortfolioData] = useState(null);
  const [error, setError] = useState(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  
  // Automatically load the CSV file when component mounts
  useEffect(() => {
    const loadDefaultCSV = async () => {
      try {
        setIsLoading(true);
        
        // In a real browser environment, we would use fetch with a relative path:
        // Using a direct URL to a file with an absolute path won't work in a browser
        // This is a workaround for the demo - in production, the file should be in the public folder
        const filepath = '/data/daily/Position_and_PnL_Report.csv';
        console.log(`Loading positions from: ${filepath}`);
        
        try {
          const response = await fetch(filepath);
          const csvText = await response.text();
          
          if (!csvText.trim()) {
            setError('CSV file is empty');
            setIsLoading(false);
            return;
          }
          
          processCSVData(csvText);
        } catch (err) {
          console.error('Error loading CSV with fetch:', err);
          setError('Failed to load default position data. You can upload manually.');
          setIsLoading(false);
        }
      } catch (err) {
        console.error('Error in loadDefaultCSV:', err);
        setError('Failed to load default position data. You can upload manually.');
        setIsLoading(false);
      }
    };
    
    loadDefaultCSV();
  }, []);

  // Process CSV data
  const processCSVData = (csvText) => {
    if (!csvText.trim()) {
      setError('CSV file is empty');
      setIsLoading(false);
      return;
    }

    // Parse CSV more robustly with Papa
    Papa.parse(csvText, {
      header: false, // We'll manually extract headers
      skipEmptyLines: true,
      complete: (results) => {
        try {
          const headers = results.data[0];
          
          // Find column indexes for key fields
          const deltaInlotsIndex = headers.findIndex(h => h.trim() === 'Delta_inlots');
          const deltaMTIndex = headers.findIndex(h => h.trim() === 'Delta_MT');
          const exeTypeIndex = headers.findIndex(h => h.trim() === 'exe_type');
          
          // Map data rows
          const processedRows = results.data.slice(1).map(values => {
            return {
              product_name: values[0],
              transaction_date: values[1],
              portfolio: values[2],
              subportfolio: values[3]?.trim().toUpperCase(),
              active_lots: values[6],
              contract_month: values[7],
              current_premium: values[11],
              maturity_date: values[12],
              settle_price: values[13],
              'mtm-usd': values[15],
              'Delta_MT': values[deltaMTIndex],
              'gamma': values[18],
              'vega': values[19],
              'theta': values[20],
              'exe_type': values[exeTypeIndex],
              'Delta_inlots': values[deltaInlotsIndex]
            };
          });
          
          const processed = processPositionData(processedRows);
          setPortfolioData(processed);
          setError(null);
          setIsLoading(false);
          
          // If a callback was provided, pass the data up
          if (onDataLoaded) {
            onDataLoaded(processedRows);
          }
        } catch (err) {
          console.error('Processing error:', err);
          setError('Error processing CSV data: ' + err.message);
          setIsLoading(false);
        }
      },
      error: (err) => {
        console.error('Parse error:', err);
        setError('Error parsing CSV file: ' + err.message);
        setIsLoading(false);
      }
    });
  };

  // Handle file upload from the UI
  const handleFileUpload = (event) => {
    const file = event.target.files[0];
    if (!file) return;

    setError(null);
    setIsLoading(true);

    const reader = new FileReader();
    reader.onload = (e) => {
      processCSVData(e.target.result);
    };
    reader.onerror = () => {
      setError('Error reading file');
      setIsLoading(false);
    };
    reader.readAsText(file);
  };

  const exportToPDF = async () => {
    try {
      const element = document.getElementById('spread-portfolio-report');
      setIsExporting(true);
  
      // Create formatted date string
      const today = new Date();
      const formattedDate = format(today, 'yyyy.MM.dd');
      const filename = `${formattedDate} - Positions`;
  
      // Add PDF styles
      const style = document.createElement('style');
      style.textContent = `
        @page {
          margin: 0.5in;
          size: 12in 18in landscape;
        }
        .pagebreak {
          clear: both;
          page-break-after: always;
          break-after: page;
          height: 0;
          visibility: hidden;
        }
      `;
      document.head.appendChild(style);
  
      // Generate PDF directly and download
      await html2pdf().set({
        margin: 0.5,
        filename: `${filename}.pdf`,
        image: { type: 'jpeg', quality: 1 },
        html2canvas: { 
          scale: 2,
          logging: true,
          letterRendering: true
        },
        jsPDF: { 
          unit: 'in',
          format: [12, 18],
          orientation: 'landscape',
          compress: true
        }
      }).from(element).save();
  
      document.head.removeChild(style);
      alert('PDF downloaded successfully');
      
    } catch (error) {
      console.error('Error exporting PDF:', error);
      alert(`Failed to export PDF: ${error.message}`);
    } finally {
      setIsExporting(false);
    }
  };

  // Helper to check if portfolioData has content
  const hasPortfolioData = portfolioData && Object.keys(portfolioData).length > 0;

  // Header component with export button and total PnL
  const Header = () => (
    <div className="bg-white rounded-lg shadow-sm p-4 mb-6 flex justify-between items-center">
      <div className="flex items-center gap-4">
        <h1 className="text-2xl font-bold text-gray-800">PROPUK1 Portfolio Analysis</h1>
        {hasPortfolioData && (
          <MTMDisplay 
            value={Object.values(portfolioData).reduce((total, portfolio) => 
              total + portfolio.mtm, 0
            )} 
          />
        )}
      </div>
      
      <div className="flex space-x-4">
        {hasPortfolioData && (
          <button
            onClick={exportToPDF}
            disabled={isExporting}
            className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded flex items-center"
          >
            {isExporting ? 'Exporting...' : 'Export PDF'}
          </button>
        )}
        
        <label className="cursor-pointer bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded flex items-center">
          {hasPortfolioData ? 'Upload New File' : 'Upload Positions CSV'}
          <input
            type="file"
            accept=".csv"
            onChange={handleFileUpload}
            className="hidden"
          />
        </label>
      </div>
    </div>
  );

  return (
    <div className="p-4 max-w-7xl mx-auto">
      <Header />

      {!hasPortfolioData && !error && !isLoading && (
        <div className="text-center py-20 bg-white rounded-lg shadow">
          <h2 className="text-xl font-semibold text-gray-700 mb-4">No Portfolio Data Loaded</h2>
          <p className="text-gray-600 mb-6">Upload a CSV file to analyze spread positions.</p>
          <label className="cursor-pointer bg-blue-600 hover:bg-blue-700 text-white px-6 py-3 rounded-md shadow-sm text-lg inline-flex items-center">
            <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-2" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M3 17a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zM6.293 6.707a1 1 0 010-1.414l3-3a1 1 0 011.414 0l3 3a1 1 0 01-1.414 1.414L11 5.414V13a1 1 0 11-2 0V5.414L7.707 6.707a1 1 0 01-1.414 0z" clipRule="evenodd" />
            </svg>
            Upload Positions File
            <input
              type="file"
              accept=".csv"
              onChange={handleFileUpload}
              className="hidden"
            />
          </label>
        </div>
      )}

      {error ? (
        <div className="text-red-600 bg-red-50 p-4 rounded-md border border-red-200">{error}</div>
      ) : isLoading ? (
        <div className="text-center py-8 flex flex-col items-center justify-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mb-4"></div>
          <span className="text-gray-700">Processing data...</span>
        </div>
      ) : hasPortfolioData && (
        <div id="spread-portfolio-report" className="bg-white rounded-lg shadow-lg p-6">
          <PortfolioReport portfolioData={portfolioData} />
          <div className="pagebreak" />
          <TotalPosition portfolioData={portfolioData} />
        </div>
      )}
    </div>
  );
};

export default SpreadPosition;