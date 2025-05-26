import React, { useState, useEffect } from 'react';
import { processPositionData } from '../../utils/spread/dataProcessor';
import { format, parse } from 'date-fns';
import Papa from 'papaparse';
import html2pdf from 'html2pdf.js';
import { PortfolioReport } from './PortfolioReport';
import { TotalPosition } from './TotalPosition';
import { MTMDisplay } from './common/MTMDisplay';
import { ReportSummary } from './common/ReportSummary';
import { PrintStyles } from './common/PrintStyles';

/**
 * SpreadPosition component integrating the portfolio-analysis functionality
 */
const SpreadPosition = ({ onDataLoaded, onFileSelected }) => {
  const [portfolioData, setPortfolioData] = useState(null);
  const [error, setError] = useState(null);
  const [isExporting, setIsExporting] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [availableDates, setAvailableDates] = useState([]);
  const [selectedDate, setSelectedDate] = useState(null);
  const [previousDateData, setPreviousDateData] = useState(null);
  const [showComparison, setShowComparison] = useState(false);
  
  // Fetch available dates from the server
  const fetchAvailableDates = async () => {
      try {
        setIsLoading(true);
        
        // Fetch the positions manifest
        const manifestResponse = await fetch('/data/daily/positions-manifest.json');
        
        if (!manifestResponse.ok) {
          // Fallback to default files if manifest doesn't exist
          console.warn('Positions manifest not found, using default files');
          const files = [
            { date: new Date(2025, 4, 5), file: 'Position_and_PnL_Report_V0.32_BOD_05 May 2025.csv' },
            { date: new Date(2025, 4, 2), file: 'Position_and_PnL_Report_V0.32_BOD_02 May 2025 (1).csv' }
          ];
          
          setAvailableDates(files);
          if (files.length > 0) {
            setSelectedDate(files[0]);
            await loadPositionDataForDate(files[0]);
          }
          return;
        }
        
        const manifest = await manifestResponse.json();
        
        // Convert manifest entries to the expected format
        const files = manifest.positions.map(entry => ({
          date: new Date(entry.date),
          file: entry.file,
          displayName: entry.displayName
        }));
        
        // Sort dates in descending order (newest first)
        const dates = files.sort((a, b) => b.date - a.date);
        
        setAvailableDates(dates);
        
        // Set the most recent date as the selected date
        if (dates.length > 0) {
          setSelectedDate(dates[0]);
          await loadPositionDataForDate(dates[0]);
          // Notify parent component of selected file
          if (onFileSelected && dates[0].file) {
            onFileSelected(dates[0].file);
          }
        } else {
          setError('No position data available');
          setIsLoading(false);
        }
      } catch (err) {
        console.error('Error fetching available dates:', err);
        setError('Failed to load position data. You can upload manually.');
        setIsLoading(false);
      }
    };

  // Fetch available dates on mount and periodically refresh
  useEffect(() => {
    fetchAvailableDates();
    
    // Refresh every 30 seconds to catch new files
    const intervalId = setInterval(fetchAvailableDates, 30000);
    
    return () => clearInterval(intervalId);
  }, []);
  
  // Load position data for a specific date
  const loadPositionDataForDate = async (dateInfo) => {
    try {
      setIsLoading(true);
      
      // Use the actual file path from the dateInfo object
      const filepath = `/data/daily/${dateInfo.file}`;
      console.log(`Loading positions from: ${filepath} for date: ${dateInfo.date.toLocaleDateString()}`);
      
      try {
        const response = await fetch(filepath);
        
        if (!response.ok) {
          throw new Error(`Failed to fetch file (status: ${response.status})`);
        }
        
        const csvText = await response.text();
        
        if (!csvText.trim()) {
          setError('CSV file is empty');
          setIsLoading(false);
          return;
        }
        
        processCSVData(csvText);
      } catch (err) {
        console.error('Error loading CSV with fetch:', err);
        
        // Fall back to the default file if the specific one fails
        try {
          console.log('Falling back to default position file');
          const fallbackResponse = await fetch('/data/daily/Position_and_PnL_Report.csv');
          const fallbackCsvText = await fallbackResponse.text();
          
          if (!fallbackCsvText.trim()) {
            setError('CSV file is empty');
          } else {
            processCSVData(fallbackCsvText);
          }
        } catch (fallbackErr) {
          console.error('Fallback also failed:', fallbackErr);
          setError(`Failed to load position data for ${dateInfo.date.toLocaleDateString()}. You can upload manually.`);
        }
        
        setIsLoading(false);
      }
    } catch (err) {
      console.error('Error in loadPositionDataForDate:', err);
      setError(`Failed to load position data for ${dateInfo.date.toLocaleDateString()}. You can upload manually.`);
      setIsLoading(false);
    }
  };

  // Process CSV data
  const processCSVData = (csvText, isPreviousData = false) => {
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
          
          processPositionData(processedRows).then(processed => {
            if (isPreviousData) {
              setPreviousDateData(processed);
            } else {
              setPortfolioData(processed);
              
              // If a callback was provided, pass the data up
              if (onDataLoaded) {
                onDataLoaded(processedRows);
              }
            }
            
            setError(null);
            setIsLoading(false);
          }).catch(err => {
            console.error('Error processing position data:', err);
            setError('Failed to process position data: ' + err.message);
            setIsLoading(false);
          });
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
  
  // Load the comparison data for a previous date
  const loadComparisonData = async (previousDateInfo) => {
    try {
      // Use the actual file path for the previous date
      const filepath = `/data/daily/${previousDateInfo.file}`;
      console.log(`Loading comparison data from: ${filepath} for date: ${previousDateInfo.date.toLocaleDateString()}`);
      
      const response = await fetch(filepath);
      
      if (!response.ok) {
        throw new Error(`Failed to fetch comparison file (status: ${response.status})`);
      }
      
      const csvText = await response.text();
      
      if (!csvText.trim()) {
        console.error('Comparison CSV file is empty');
        return;
      }
      
      // Process this as previous date data
      processCSVData(csvText, true);
      
      // Enable comparison mode
      setShowComparison(true);
    } catch (err) {
      console.error('Error loading comparison data:', err);
      
      // Try falling back to the default file
      try {
        console.log('Falling back to default position file for comparison');
        const fallbackResponse = await fetch('/data/daily/Position_and_PnL_Report.csv');
        const fallbackCsvText = await fallbackResponse.text();
        
        if (!fallbackCsvText.trim()) {
          console.error('Fallback comparison CSV file is empty');
        } else {
          processCSVData(fallbackCsvText, true);
          setShowComparison(true);
        }
      } catch (fallbackErr) {
        console.error('Fallback comparison also failed:', fallbackErr);
      }
    }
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
      
      // Add PDF footer with page numbers
      const footer = function(pdf, pageInfo) {
        pdf.setFontSize(8);
        pdf.setTextColor(100, 100, 100);
        pdf.text(
          `PROPUK1 Portfolio Analysis - Page ${pageInfo.pageNumber} of ${pageInfo.totalPages} - Generated: ${formattedDate}`,
          pdf.internal.pageSize.getWidth() / 2, 
          pdf.internal.pageSize.getHeight() - 0.3, 
          { align: 'center' }
        );
      };
  
      // Generate PDF directly and download
      await html2pdf().set({
        margin: [0.5, 0.5, 0.7, 0.5], // Top, right, bottom, left
        filename: `${filename}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { 
          scale: 2,
          useCORS: true,
          logging: false,
          letterRendering: true
        },
        jsPDF: { 
          unit: 'in',
          format: [12, 18],
          orientation: 'landscape',
          compress: true,
          hotfixes: ['px_scaling'],
          footer: footer
        },
        pagebreak: { mode: 'avoid-all', after: '.pagebreak' }
      }).from(element).save();
  
      // Show success message with tooltip info
      const successMessage = document.createElement('div');
      successMessage.className = 'fixed bottom-4 right-4 bg-green-100 border-l-4 border-green-500 text-green-700 p-4 rounded shadow-lg';
      successMessage.innerHTML = `
        <div class="flex items-center">
          <div class="py-1 mr-2">✓</div>
          <div>
            <p class="font-bold">PDF Downloaded Successfully</p>
            <p class="text-sm">File saved as: ${filename}.pdf</p>
          </div>
        </div>
      `;
      document.body.appendChild(successMessage);
      
      // Remove the message after 3 seconds
      setTimeout(() => {
        document.body.removeChild(successMessage);
      }, 3000);
      
    } catch (error) {
      console.error('Error exporting PDF:', error);
      
      // Show error message
      const errorMessage = document.createElement('div');
      errorMessage.className = 'fixed bottom-4 right-4 bg-red-100 border-l-4 border-red-500 text-red-700 p-4 rounded shadow-lg';
      errorMessage.innerHTML = `
        <div class="flex">
          <div class="py-1 mr-2">❌</div>
          <div>
            <p class="font-bold">PDF Export Failed</p>
            <p class="text-sm">${error.message}</p>
          </div>
        </div>
      `;
      document.body.appendChild(errorMessage);
      
      // Remove the message after 5 seconds
      setTimeout(() => {
        document.body.removeChild(errorMessage);
      }, 5000);
    } finally {
      setIsExporting(false);
    }
  };

  // Helper to check if portfolioData has content
  const hasPortfolioData = portfolioData && Object.keys(portfolioData).length > 0;

  // Header component with date selector, export button and total PnL
  const Header = () => {
    // Format date display
    const formatDateDisplay = (dateInfo) => {
      if (!dateInfo || !dateInfo.date) return 'No Date Selected';
      return format(dateInfo.date, 'MMMM d, yyyy');
    };
    
    return (
      <div className="bg-white rounded-lg shadow-sm p-4 mb-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <h1 className="text-2xl font-bold text-gray-800">PROPUK1 Portfolio Analysis</h1>
          {hasPortfolioData && (
            <MTMDisplay 
              value={Object.values(portfolioData).reduce((total, portfolio) => 
                total + portfolio.mtm, 0
              )} 
            />
          )}
        </div>
        
        {availableDates.length > 0 && (
          <div className="flex flex-col sm:flex-row gap-4 w-full sm:w-auto">
            <div className="flex flex-col">
              <label htmlFor="dateSelector" className="text-sm font-medium text-gray-600 mb-1">
                Position Date
              </label>
              <select
                id="dateSelector"
                value={selectedDate ? selectedDate.date.toISOString() : ''}
                onChange={(e) => {
                  const selected = availableDates.find(
                    d => d.date.toISOString() === e.target.value
                  );
                  setSelectedDate(selected);
                  loadPositionDataForDate(selected);
                  setShowComparison(false); // Reset comparison when date changes
                  // Notify parent component of selected file
                  if (onFileSelected && selected.file) {
                    onFileSelected(selected.file);
                  }
                }}
                className="bg-white border border-gray-300 text-gray-900 text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block w-full p-2.5"
              >
                {availableDates.map((dateInfo) => (
                  <option key={dateInfo.date.toISOString()} value={dateInfo.date.toISOString()}>
                    {formatDateDisplay(dateInfo)}
                  </option>
                ))}
              </select>
            </div>
            
            {selectedDate && availableDates.length > 1 && (
              <div className="flex flex-col">
                <label htmlFor="compareSelector" className="text-sm font-medium text-gray-600 mb-1">
                  Compare With
                </label>
                <select
                  id="compareSelector"
                  value={showComparison && previousDateData ? 'selected' : 'none'}
                  onChange={(e) => {
                    if (e.target.value === 'none') {
                      setShowComparison(false);
                      setPreviousDateData(null);
                    } else {
                      // Get the selected date for comparison
                      const compareDate = availableDates.find(
                        d => d.date.toISOString() === e.target.value
                      );
                      if (compareDate) {
                        loadComparisonData(compareDate);
                      }
                    }
                  }}
                  className="bg-white border border-gray-300 text-gray-900 text-sm rounded-lg focus:ring-blue-500 focus:border-blue-500 block w-full p-2.5"
                >
                  <option value="none">No Comparison</option>
                  {availableDates
                    .filter(dateInfo => dateInfo.date.toISOString() !== selectedDate.date.toISOString())
                    .map((dateInfo) => (
                      <option key={dateInfo.date.toISOString()} value={dateInfo.date.toISOString()}>
                        {formatDateDisplay(dateInfo)}
                      </option>
                    ))}
                </select>
              </div>
            )}
          </div>
        )}
        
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
  };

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
        <>
          {/* Add print styles for PDF export */}
          <PrintStyles />
          
          {/* Report summary section with comparison */}
          <ReportSummary 
            portfolioData={portfolioData} 
            comparisonData={previousDateData}
            isComparing={showComparison}
          />
          
          {/* Main report content */}
          <div id="spread-portfolio-report" className="space-y-6">
            <PortfolioReport 
              portfolioData={portfolioData} 
              comparisonData={previousDateData}
              isComparing={showComparison}
            />
            <div className="pagebreak" />
            <TotalPosition portfolioData={portfolioData} />
          </div>
        </>
      )}
    </div>
  );
};

export default SpreadPosition;