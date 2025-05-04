// This script manually edits package.json to add the dependencies
// without requiring npm install

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

// Get the directory name
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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
  
  console.log('\nNow run these commands in Windows Command Prompt:');
  console.log('1. cd C:\\Users\\paulp\\option-portfolio-analysis');
  console.log('2. rmdir /s /q node_modules     (deletes node_modules)');
  console.log('3. del package-lock.json        (deletes package-lock.json)');
  console.log('4. npm install                  (reinstalls dependencies)');
  console.log('5. npm run dev                  (runs the app)');
  
} catch (error) {
  console.error('Error updating package.json:', error);
}