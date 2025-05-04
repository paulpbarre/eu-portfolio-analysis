// This script manually edits package.json to add the dependencies
// without requiring npm install

const fs = require('fs');
const path = require('path');

// Path to package.json
const packageJsonPath = path.join(__dirname, 'package.json');

try {
  // Read the current package.json
  const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8'));
  
  // Add the dependencies if they don't exist
  if (!packageJson.dependencies['html2pdf.js']) {
    packageJson.dependencies['html2pdf.js'] = "^0.10.1";
    console.log('Added html2pdf.js dependency');
  }
  
  if (!packageJson.dependencies['date-fns']) {
    packageJson.dependencies['date-fns'] = "^2.30.0";
    console.log('Added date-fns dependency');
  }
  
  // Write the updated package.json
  fs.writeFileSync(packageJsonPath, JSON.stringify(packageJson, null, 2));
  console.log('Successfully updated package.json');
  
  console.log('\nNow run npm install for a clean install:');
  console.log('1. Delete node_modules folder (manually in Windows explorer)');
  console.log('2. Delete package-lock.json (manually in Windows explorer)');
  console.log('3. Run: npm install (from Windows command prompt, not WSL)');
  
} catch (error) {
  console.error('Error updating package.json:', error);
}