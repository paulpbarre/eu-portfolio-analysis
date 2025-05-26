# Option Portfolio Analysis

A comprehensive dashboard for analyzing options portfolios with advanced risk metrics, volatility analysis, and ML-powered forecasting.

## Features

### Core Features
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

## Data Format

The application uses CSV files with position data stored directly in the `/data/daily/` directory. The system supports two types of files:

1. CSV files named with the date format: `positions_YYYY-MM-DD.csv`
2. CSV files with the original naming: `Position_and_PnL_Report_V0.32_BOD_DD MMM YYYY.csv`

The CSV files should contain the following columns:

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