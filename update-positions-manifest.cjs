#!/usr/bin/env node

/**
 * Script to update the positions manifest file
 * Usage: node update-positions-manifest.js
 */

const fs = require('fs');
const path = require('path');

const MANIFEST_PATH = './public/data/daily/positions-manifest.json';
const DATA_DIR = './public/data/daily';

// Read existing manifest or create new one
let manifest = { positions: [] };
if (fs.existsSync(MANIFEST_PATH)) {
  manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
}

// Get all CSV files in the directory
const files = fs.readdirSync(DATA_DIR)
  .filter(file => file.endsWith('.csv') && file.includes('Position_and_PnL_Report'));

// Extract date from filename
function extractDateFromFilename(filename) {
  // Try to match various date patterns
  const patterns = [
    /BOD_(\d{1,2})\s+(\w+)\s+(\d{4})/i,  // BOD_23 May 2025
    /(\d{4})-(\d{2})-(\d{2})/,            // 2025-05-23
    /positions_(\d{4})-(\d{2})-(\d{2})/   // positions_2025-01-31
  ];
  
  for (const pattern of patterns) {
    const match = filename.match(pattern);
    if (match) {
      if (pattern === patterns[0]) {
        // Parse "BOD_23 May 2025" format
        const months = {
          'January': 0, 'February': 1, 'March': 2, 'April': 3,
          'May': 4, 'June': 5, 'July': 6, 'August': 7,
          'September': 8, 'October': 9, 'November': 10, 'December': 11,
          'Jan': 0, 'Feb': 1, 'Mar': 2, 'Apr': 3,
          'May': 4, 'Jun': 5, 'Jul': 6, 'Aug': 7,
          'Sep': 8, 'Oct': 9, 'Nov': 10, 'Dec': 11
        };
        const day = parseInt(match[1]);
        const month = months[match[2]];
        const year = parseInt(match[3]);
        return new Date(year, month, day);
      } else {
        // Parse ISO format
        return new Date(match[1], parseInt(match[2]) - 1, match[3]);
      }
    }
  }
  return null;
}

// Update manifest with discovered files
const newPositions = [];
files.forEach(file => {
  const date = extractDateFromFilename(file);
  if (date) {
    const isoDate = date.toISOString().split('T')[0];
    const displayName = date.toLocaleDateString('en-US', { 
      year: 'numeric', 
      month: 'long', 
      day: 'numeric' 
    });
    
    // Check if already in manifest
    const exists = manifest.positions.some(p => p.file === file);
    if (!exists) {
      newPositions.push({
        date: isoDate,
        file: file,
        displayName: displayName
      });
    }
  }
});

// Add new positions to manifest
manifest.positions.push(...newPositions);

// Sort by date descending
manifest.positions.sort((a, b) => new Date(b.date) - new Date(a.date));

// Write updated manifest
fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2));

console.log('Positions manifest updated:');
console.log(`- Total positions: ${manifest.positions.length}`);
console.log(`- New positions added: ${newPositions.length}`);
if (newPositions.length > 0) {
  console.log('\nNew files added:');
  newPositions.forEach(p => console.log(`  - ${p.displayName}: ${p.file}`));
}