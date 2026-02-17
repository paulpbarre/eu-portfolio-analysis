# EU Portfolio Analysis

A comprehensive dashboard for analyzing EU-BUTTER and EU-SMP options portfolios with advanced risk metrics, volatility analysis, and ML-powered forecasting.

**This application is specifically configured for EU-BUTTER and EU-SMP portfolios.**

## Features

### Spread Report
- Analyzes positions from **EU-BUTTER** and **EU-SMP** portfolios
- Supports three main subportfolio types:
  - **DIRECTION**: Similar to Directional positions in PROPUK1
  - **EXCHANGESPREAD**: Similar to SMPEXCHANGE3 capabilities
  - **VOLATILITY**: Similar to EEXVOL capabilities
- Real-time MTM calculations with forward curve support
- Date comparison functionality
- PDF export capability

### Option Report (Dashboard)
- **Portfolio Toggle**: Switch between EU-BUTTER and EU-SMP portfolios
- Focus on VOLATILITY subportfolio positions
- **Greek Analysis**: Visualize delta, gamma, vega, and theta exposures
- **Position Analysis**: Analyze option positions by strike, expiry, and type
- **PnL Scenario Analysis**: Simulate PnL under different price movement scenarios

### Advanced Features (Claude 3.7 Upgrade)
- **Advanced Risk Metrics**: Value at Risk (VaR), Expected Shortfall, concentration risk
- **Portfolio Stress Testing**: Test portfolio against predefined and custom stress scenarios
- **ML-powered Volatility Forecasting**: Pattern-based volatility predictions
- **Optimal Hedging Recommendations**: Get intelligent hedging suggestions
- **Interactive Position Builder**: Create what-if scenarios and see immediate risk impact
- **3D Volatility Surface Visualization**: Explore implied volatility across strikes and expiries
- **Cross-product Correlation Analysis**: Analyze correlations between different products

## Technology Stack

- **Frontend**: React, TailwindCSS
- **Data Visualization**: Recharts, Plotly (for 3D)
- **Data Processing**: Papa Parse
- **ML/Analytics**: Custom JavaScript implementations of financial models

## Getting Started

1. Install dependencies:
   ```
   npm install
   ```

2. Run the development server:
   ```
   npm run dev
   ```

3. Build for production:
   ```
   npm run build
   ```

## Key Differences from PROPUK1 Analysis

This application is based on the option-portfolio-analysis codebase but configured specifically for EU portfolios:

1. **Portfolio Filtering**:
   - Filters for `EU-BUTTER` and `EU-SMP` portfolios instead of `PROPUK1`

2. **Subportfolio Names**:
   - Handles EU-specific naming conventions:
     - `DIRECTION` (equivalent to `DIRECTIONAL`)
     - `EXCHANGESPREAD` (equivalent to `SMPEXCHANGE` type books)
     - `VOLATILITY` (equivalent to `VOL` books)

3. **Option Dashboard**:
   - Added toggle button in the top-right to switch between EU-BUTTER and EU-SMP portfolios
   - Each portfolio shows only its VOLATILITY subportfolio positions

4. **Branding**:
   - All titles and references updated to "EU Portfolio Analysis"
   - PDF exports labeled as "EU Portfolio Analysis"

5. **Products**:
   - EU-BUTTER portfolio typically contains EU-BUTTER-MA positions
   - EU-SMP portfolio typically contains EU-SMP-MA positions

## Data Format

The application uses CSV files with position data stored directly in the `/data/daily/` directory. The system supports two types of files:

1. CSV files named with the date format: `positions_YYYY-MM-DD.csv`
2. CSV files with the original naming: `Position_and_PnL_Report_V0.32_BOD_DD MMM YYYY.csv`

The CSV files should contain the following columns:

- **product_name**: Product identifier (e.g., EU-BUTTER-MA, EU-SMP-MA)
- **transaction_date**: Date of the transaction
- **portfolio**: Must be `EU-BUTTER` or `EU-SMP` for this application
- **subportfolio**: DIRECTION, EXCHANGESPREAD, or VOLATILITY
- **strike**: Strike price for options
- **derivative_type**: VANILLA_CALL, VANILLA_PUT, or FUTURE
- **current_premium**: Current option premium
- **maturity_date**: Maturity date in DD/MM/YYYY format
- **underlying_price**: Current underlying asset price
- **Delta_inlots**: Delta in lots
- **gamma**: Gamma Greek
- **vega**: Vega Greek
- **theta**: Theta Greek
- **is_live**: Should be TRUE for active positions

### Using Historical Position Data

The application automatically detects all available position files in the `/data/daily/` directory and allows users to:

- Select different dates to view historical position data
- Compare positions between dates to see changes over time
- Generate reports showing changes in portfolio values

## Component Overview

1. **VolatilityDashboard**: Main dashboard with greek profiles and position analysis
2. **AdvancedRiskPanel**: VaR, Expected Shortfall, and portfolio concentration metrics
3. **StressTestingPanel**: Scenario-based stress testing with interactive scenarios
4. **VolatilityForecastPanel**: ML-based volatility forecasting and seasonality analysis
5. **HedgingRecommendations**: AI-driven hedging suggestions based on portfolio exposure
6. **PositionBuilder**: Interactive tool for building and analyzing hypothetical positions
7. **VolatilitySurface3D**: 3D visualization of volatility surface with slice views
8. **CrossProductCorrelation**: Analysis of correlations between products

## License

MIT