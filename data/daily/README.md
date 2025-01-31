# Daily Position Data

This directory contains daily position CSV files for the options portfolio analysis.

## File Naming Convention
Files should be named as: `positions_YYYY-MM-DD.csv`
Example: `positions_2025-01-31.csv`

## Data Requirements
Required CSV columns:
- product_name
- transaction_date
- portfolio
- subportfolio
- strike
- derivative_type (VANILLA_CALL or VANILLA_PUT)
- current_premium
- maturity_date
- underlying_price
- Delta_inlots
- gamma
- vega
- theta

## Notes
- This directory is git-ignored except for this README
- Only the most recent file will be used for analysis
- Files are automatically processed by date# Option Portfolio Analysis
