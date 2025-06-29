// API endpoint to scan for CSV files
// This will be called by the frontend to get real-time file updates

export async function scanPositionFiles() {
  try {
    // In a real implementation, this would be handled by a backend API
    // For now, we'll use the manifest approach but with better error handling
    
    const response = await fetch(`/data/daily/positions-manifest.json?t=${Date.now()}`);
    
    if (!response.ok) {
      throw new Error('Failed to fetch manifest');
    }
    
    const manifest = await response.json();
    return manifest.positions || [];
    
  } catch (error) {
    console.error('Error scanning position files:', error);
    
    // Fallback: try to fetch known files directly
    const fallbackFiles = [
      'Position_and_PnL_Report_V0.32_BOD_27 Jun 2025.csv',
      'Position_and_PnL_Report_V0.32_BOD_26 Jun 2025.csv',
      'Position_and_PnL_Report_V0.32_BOD_23 May 2025.csv',
      'Position_and_PnL_Report_V0.32_BOD_05 May 2025.csv',
      'Position_and_PnL_Report_V0.32_BOD_02 May 2025 (1).csv'
    ];
    
    const availableFiles = [];
    
    for (const file of fallbackFiles) {
      try {
        const testResponse = await fetch(`/data/daily/${file}`, { method: 'HEAD' });
        if (testResponse.ok) {
          // Extract date from filename
          const dateMatch = file.match(/BOD_(\d{1,2})\s+(\w+)\s+(\d{4})/);
          if (dateMatch) {
            const months = {
              'Jan': 0, 'Feb': 1, 'Mar': 2, 'Apr': 3, 'May': 4, 'Jun': 5,
              'Jul': 6, 'Aug': 7, 'Sep': 8, 'Oct': 9, 'Nov': 10, 'Dec': 11
            };
            const day = parseInt(dateMatch[1]);
            const month = months[dateMatch[2]];
            const year = parseInt(dateMatch[3]);
            const date = new Date(year, month, day);
            
            availableFiles.push({
              date: date.toISOString().split('T')[0],
              file: file,
              displayName: date.toLocaleDateString('en-US', { 
                year: 'numeric', 
                month: 'long', 
                day: 'numeric' 
              })
            });
          }
        }
      } catch (err) {
        // File doesn't exist, continue
      }
    }
    
    return availableFiles.sort((a, b) => new Date(b.date) - new Date(a.date));
  }
}