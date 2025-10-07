#!/usr/bin/env node

/**
 * Auto-update positions manifest - watches for new CSV files and updates manifest
 * Can be run manually or set up as a scheduled task
 */

const fs = require('fs');
const path = require('path');

// Use relative paths from the script location
const PROJECT_ROOT = path.resolve(__dirname, '..');
const MANIFEST_PATH = path.join(PROJECT_ROOT, 'public', 'data', 'daily', 'positions-manifest.json');
const DATA_DIR = path.join(PROJECT_ROOT, 'public', 'data', 'daily');

console.log('Auto-update positions script');
console.log('Project root:', PROJECT_ROOT);
console.log('Data directory:', DATA_DIR);
console.log('Manifest path:', MANIFEST_PATH);

// Ensure directories exist
if (!fs.existsSync(DATA_DIR)) {
  console.error('Data directory does not exist:', DATA_DIR);
  process.exit(1);
}

// Read existing manifest or create new one
let manifest = { positions: [] };
if (fs.existsSync(MANIFEST_PATH)) {
  try {
    manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  } catch (error) {
    console.error('Error reading manifest:', error);
    manifest = { positions: [] };
  }
}

// Get all CSV files in the directory
const files = fs.readdirSync(DATA_DIR)
  .filter(file => {
    const isCSV = file.toLowerCase().endsWith('.csv');
    const isPositionReport = file.includes('Position_and_PnL_Report');
    return isCSV && isPositionReport;
  });

console.log(`Found ${files.length} position CSV files`);

// Extract date from filename
function extractDateFromFilename(filename) {
  // Try to match various date patterns
  const patterns = [
    /BOD_(\d{1,2})\s+(\w+)\s+(\d{4})/i,  // BOD_23 May 2025
    /(\d{4})-(\d{2})-(\d{2})/,            // 2025-05-23
    /positions_(\d{4})-(\d{2})-(\d{2})/,  // positions_2025-01-31
    /(\d{1,2})[-_](\w+)[-_](\d{4})/       // 23-May-2025 or 23_May_2025
  ];
  
  for (const pattern of patterns) {
    const match = filename.match(pattern);
    if (match) {
      if (pattern === patterns[0] || pattern === patterns[3]) {
        // Parse "BOD_23 May 2025" or "23-May-2025" format
        const months = {
          'january': 0, 'february': 1, 'march': 2, 'april': 3,
          'may': 4, 'june': 5, 'july': 6, 'august': 7,
          'september': 8, 'october': 9, 'november': 10, 'december': 11,
          'jan': 0, 'feb': 1, 'mar': 2, 'apr': 3,
          'may': 4, 'jun': 5, 'jul': 6, 'aug': 7,
          'sep': 8, 'oct': 9, 'nov': 10, 'dec': 11
        };
        const day = parseInt(match[1]);
        const monthName = match[2].toLowerCase(); // Conversion en minuscules
        const month = months[monthName] ?? months[monthName.substr(0, 3)];
        const year = parseInt(match[3]);
        
        if (month !== undefined) {
          return new Date(year, month, day);
        }
      } else {
        // Parse ISO format
        return new Date(match[1], parseInt(match[2]) - 1, match[3]);
      }
    }
  }
  
  console.warn(`Could not extract date from filename: ${filename}`);
  return null;
}

// Store previous manifest for comparison
const previousFiles = manifest.positions.map(p => p.file);

// Rebuild manifest from scratch based on existing files
const updatedPositions = [];
const newFiles = [];
const deletedFiles = [];

// Process all currently existing files
files.forEach(file => {
  const date = extractDateFromFilename(file);
  if (date) {
    const isoDate = date.toISOString().split('T')[0];
    const displayName = date.toLocaleDateString('en-US', { 
      year: 'numeric', 
      month: 'long', 
      day: 'numeric' 
    });
    
    // Check if this is a new file
    if (!previousFiles.includes(file)) {
      newFiles.push(file);
    }
    
    updatedPositions.push({
      date: isoDate,
      file: file,
      displayName: displayName
    });
  }
});

// Find deleted files
previousFiles.forEach(file => {
  if (!files.includes(file)) {
    deletedFiles.push(file);
  }
});

// Update manifest with only existing files
manifest.positions = updatedPositions;

// Sort by date descending (newest first)
manifest.positions.sort((a, b) => new Date(b.date) - new Date(a.date));

// Write updated manifest
fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2));

console.log('\nManifest update complete:');
console.log(`- Total positions: ${manifest.positions.length}`);
console.log(`- New files added: ${newFiles.length}`);
console.log(`- Files removed: ${deletedFiles.length}`);

if (newFiles.length > 0) {
  console.log('\nNew files added:');
  newFiles.forEach(file => console.log(`  - ${file}`));
}

if (deletedFiles.length > 0) {
  console.log('\nFiles removed:');
  deletedFiles.forEach(file => console.log(`  - ${file}`));
}

// Show current manifest content
console.log('\nCurrent manifest positions:');
manifest.positions.forEach(p => {
  console.log(`  - ${p.displayName} (${p.date}): ${p.file}`);
});

// Optional: Watch for changes (can be enabled with --watch flag)
if (process.argv.includes('--watch')) {
  console.log('\nWatching for changes...');
  fs.watch(DATA_DIR, (eventType, filename) => {
    if (filename && filename.endsWith('.csv') && filename.includes('Position_and_PnL_Report')) {
      console.log(`File ${eventType}: ${filename}`);
      // Re-run the update logic
      setTimeout(() => {
        console.log('Re-scanning directory...');
        require(process.argv[1]);
      }, 1000);
    }
  });
}