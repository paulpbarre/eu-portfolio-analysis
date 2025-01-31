#!/usr/bin/env python3
import os
import sys
from datetime import datetime
import shutil

def update_position_file(source_file):
    """
    Copy the source position file to the data/daily directory with proper naming
    """
    try:
        # Get current date for filename
        current_date = datetime.now().strftime('%Y-%m-%d')
        
        # Construct target filename
        script_dir = os.path.dirname(os.path.abspath(__file__))
        target_dir = os.path.join(script_dir, '..', 'data', 'daily')
        target_file = os.path.join(target_dir, f'positions_{current_date}.csv')
        
        # Ensure target directory exists
        os.makedirs(target_dir, exist_ok=True)
        
        # Copy file
        shutil.copy2(source_file, target_file)
        print(f"Successfully updated positions file: {target_file}")
        
        # Clean up old files
        cleanup_old_files(target_dir)
        
    except Exception as e:
        print(f"Error updating position file: {str(e)}")
        sys.exit(1)

def cleanup_old_files(directory, keep_days=5):
    """
    Remove old position files, keeping only the most recent ones
    """
    try:
        files = [f for f in os.listdir(directory) 
                if f.startswith('positions_') and f.endswith('.csv')]
        files.sort(reverse=True)
        
        # Remove extra files
        for old_file in files[keep_days:]:
            file_path = os.path.join(directory, old_file)
            os.remove(file_path)
            print(f"Removed old file: {old_file}")
            
    except Exception as e:
        print(f"Warning: Error during cleanup: {str(e)}")

if __name__ == "__main__":
    if len(sys.argv) != 2:
        print("Usage: python update_positions.py <source_file>")
        print("Example: python update_positions.py path/to/Position_and_PnL_Report.csv")
        sys.exit(1)
        
    source_file = sys.argv[1]
    if not os.path.exists(source_file):
        print(f"Error: Source file {source_file} does not exist")
        sys.exit(1)
        
    update_position_file(source_file)