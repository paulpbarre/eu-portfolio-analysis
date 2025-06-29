# How to Add New Position Files

## Quick Start

When you add a new CSV file to the `public/data/daily` folder:

1. **Add your CSV file** to `public/data/daily/`
2. **Click the "Refresh Files" button** in the application
3. **Or run the update script manually**:
   - Windows: Double-click `scripts\update-positions.bat`
   - Mac/Linux: Run `node scripts/auto-update-positions.cjs`

## How It Works

The application uses a manifest file (`public/data/daily/positions-manifest.json`) to track available position files. This manifest must be updated when files are added or removed.

The update script will:
- Scan for all CSV files containing "Position_and_PnL_Report" 
- Add new files to the manifest
- Remove deleted files from the manifest
- Sort files by date (newest first)

## File Requirements

- Files must be CSV format
- Filename must contain "Position_and_PnL_Report"
- Date must be extractable from filename (e.g., "BOD_27 Jun 2025")

## Performance Note

The application no longer auto-detects new files to improve performance. Simply click the "Refresh Files" button after adding new CSV files to update the manifest.

## Cross-Laptop Compatibility

The application uses relative paths, so it will work on any laptop as long as:
1. Files are in `public/data/daily/` folder
2. The manifest is updated after adding files
3. The web server serves files from the public directory

## Troubleshooting

1. **New file not showing**: Run the update script
2. **Excel file added**: Convert to CSV first using the Python script
3. **Date not recognized**: Ensure filename follows pattern like "BOD_27 Jun 2025"

## Manual Process (if scripts fail)

1. Add your CSV file to `public/data/daily/`
2. Edit `public/data/daily/positions-manifest.json`
3. Add an entry like:
```json
{
  "date": "2025-06-27",
  "file": "Position_and_PnL_Report_V0.32_BOD_27 Jun 2025.csv",
  "displayName": "June 27, 2025"
}
```
4. Refresh the application