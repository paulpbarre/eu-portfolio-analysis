/**
 * Cross-product correlation analysis utilities
 */

/**
 * Generate synthetic price data for different products
 * @param {Array} productNames - Array of product names
 * @param {number} days - Number of days of history
 * @param {Object} correlationMatrix - Matrix of correlations between products
 * @returns {Object} Price history for each product
 */
export const generateSyntheticPriceHistory = (productNames, days = 252, correlationMatrix = null) => {
  const priceHistory = {};
  
  // Initialize price history for each product
  productNames.forEach(product => {
    priceHistory[product] = {
      name: product,
      prices: [],
      returns: [],
      volatility: 0.2 + Math.random() * 0.1  // Random volatility between 20-30%
    };
  });
  
  // Generate random correlation matrix if not provided
  const correlations = correlationMatrix || generateRandomCorrelationMatrix(productNames);
  
  // Generate price history with specified correlations
  const returnsMatrix = generateCorrelatedReturns(productNames, days, correlations);
  
  // Convert returns to prices
  productNames.forEach((product, i) => {
    const returns = returnsMatrix[i];
    let price = 100; // Starting price
    const prices = [price];
    
    returns.forEach(ret => {
      price *= (1 + ret);
      prices.push(price);
    });
    
    priceHistory[product].prices = prices;
    priceHistory[product].returns = returns;
    priceHistory[product].volatility = calculateVolatility(returns);
  });
  
  return {
    priceHistory,
    correlations
  };
};

/**
 * Generate a random correlation matrix
 * @param {Array} productNames - Array of product names
 * @returns {Array} Correlation matrix
 */
const generateRandomCorrelationMatrix = (productNames) => {
  const n = productNames.length;
  const matrix = Array(n).fill().map(() => Array(n).fill(0));
  
  // Fill upper triangle with random correlations
  for (let i = 0; i < n; i++) {
    matrix[i][i] = 1; // Diagonal is 1
    for (let j = i + 1; j < n; j++) {
      // Generate random correlation between -0.2 and 0.9
      const corr = -0.2 + Math.random() * 1.1;
      matrix[i][j] = corr;
      matrix[j][i] = corr; // Matrix is symmetric
    }
  }
  
  return matrix;
};

/**
 * Generate correlated returns using Cholesky decomposition
 * @param {Array} productNames - Array of product names
 * @param {number} days - Number of days of history
 * @param {Array} correlationMatrix - Matrix of correlations
 * @returns {Array} Matrix of correlated returns
 */
const generateCorrelatedReturns = (productNames, days, correlationMatrix) => {
  const n = productNames.length;
  
  // Generate uncorrelated random returns
  const uncorrelatedReturns = Array(n).fill().map(() => {
    return Array(days).fill().map(() => {
      // Generate random normal returns
      const u1 = 1 - Math.random();
      const u2 = 1 - Math.random();
      const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
      
      // Random volatility between 20-40%
      const vol = 0.2 + Math.random() * 0.2;
      const dailyVol = vol / Math.sqrt(252);
      
      return z * dailyVol;
    });
  });
  
  // Perform Cholesky decomposition of correlation matrix
  const L = choleskyDecomposition(correlationMatrix);
  
  // Generate correlated returns
  const correlatedReturns = Array(n).fill().map(() => Array(days).fill(0));
  
  for (let i = 0; i < n; i++) {
    for (let d = 0; d < days; d++) {
      let sum = 0;
      for (let j = 0; j <= i; j++) {
        sum += L[i][j] * uncorrelatedReturns[j][d];
      }
      correlatedReturns[i][d] = sum;
    }
  }
  
  return correlatedReturns;
};

/**
 * Cholesky decomposition of a symmetric positive-definite matrix
 * @param {Array} matrix - Input matrix
 * @returns {Array} Lower triangular matrix L where A = L*L'
 */
const choleskyDecomposition = (matrix) => {
  const n = matrix.length;
  const L = Array(n).fill().map(() => Array(n).fill(0));
  
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let sum = 0;
      
      if (j === i) {
        for (let k = 0; k < j; k++) {
          sum += L[j][k] * L[j][k];
        }
        L[j][j] = Math.sqrt(Math.max(0.0001, matrix[j][j] - sum));
      } else {
        for (let k = 0; k < j; k++) {
          sum += L[i][k] * L[j][k];
        }
        
        if (L[j][j] > 0) {
          L[i][j] = (matrix[i][j] - sum) / L[j][j];
        }
      }
    }
  }
  
  return L;
};

/**
 * Calculate volatility of returns
 * @param {Array} returns - Array of returns
 * @returns {number} Annualized volatility
 */
const calculateVolatility = (returns) => {
  if (!returns || returns.length === 0) return 0;
  
  const mean = returns.reduce((sum, ret) => sum + ret, 0) / returns.length;
  const variance = returns.reduce((sum, ret) => sum + Math.pow(ret - mean, 2), 0) / returns.length;
  
  // Annualize
  return Math.sqrt(variance * 252);
};

/**
 * Calculate correlation between two series
 * @param {Array} series1 - First series
 * @param {Array} series2 - Second series
 * @returns {number} Correlation coefficient
 */
export const calculateCorrelation = (series1, series2) => {
  if (!series1 || !series2 || series1.length !== series2.length || series1.length === 0) {
    return 0;
  }
  
  const n = series1.length;
  
  // Calculate means
  const mean1 = series1.reduce((sum, val) => sum + val, 0) / n;
  const mean2 = series2.reduce((sum, val) => sum + val, 0) / n;
  
  // Calculate covariance and variances
  let covariance = 0;
  let variance1 = 0;
  let variance2 = 0;
  
  for (let i = 0; i < n; i++) {
    const diff1 = series1[i] - mean1;
    const diff2 = series2[i] - mean2;
    
    covariance += diff1 * diff2;
    variance1 += diff1 * diff1;
    variance2 += diff2 * diff2;
  }
  
  // Calculate correlation
  if (variance1 === 0 || variance2 === 0) return 0;
  return covariance / Math.sqrt(variance1 * variance2);
};

/**
 * Calculate correlation matrix for a set of products
 * @param {Object} priceHistory - Price history object
 * @returns {Object} Correlation matrix and metadata
 */
export const calculateCorrelationMatrix = (priceHistory) => {
  if (!priceHistory) return { correlations: [], products: [] };
  
  const productNames = Object.keys(priceHistory);
  const n = productNames.length;
  
  // Initialize correlation matrix
  const correlations = Array(n).fill().map(() => Array(n).fill(0));
  
  // Calculate correlations
  for (let i = 0; i < n; i++) {
    correlations[i][i] = 1; // Self-correlation is 1
    
    for (let j = i + 1; j < n; j++) {
      const returns1 = priceHistory[productNames[i]].returns;
      const returns2 = priceHistory[productNames[j]].returns;
      
      const correlation = calculateCorrelation(returns1, returns2);
      correlations[i][j] = correlation;
      correlations[j][i] = correlation; // Matrix is symmetric
    }
  }
  
  return {
    correlations,
    products: productNames
  };
};

/**
 * Format correlation matrix for visualization
 * @param {Array} correlations - Correlation matrix
 * @param {Array} products - Product names
 * @returns {Array} Formatted data for visualization
 */
export const formatCorrelationMatrix = (correlations, products) => {
  const result = [];
  
  for (let i = 0; i < products.length; i++) {
    for (let j = 0; j < products.length; j++) {
      result.push({
        source: products[i],
        target: products[j],
        correlation: correlations[i][j]
      });
    }
  }
  
  return result;
};

/**
 * Calculate portfolio diversification metrics
 * @param {Array} correlations - Correlation matrix
 * @param {Array} weights - Product weights in portfolio
 * @returns {Object} Diversification metrics
 */
export const calculateDiversificationMetrics = (correlations, weights = null) => {
  const n = correlations.length;
  
  // If weights not provided, assume equal weighting
  const portfolioWeights = weights || Array(n).fill(1 / n);
  
  // Calculate average correlation
  let sumCorr = 0;
  let count = 0;
  
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      sumCorr += correlations[i][j];
      count++;
    }
  }
  
  const avgCorrelation = count > 0 ? sumCorr / count : 0;
  
  // Calculate weighted average correlation
  let weightedSumCorr = 0;
  let weightSum = 0;
  
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const weight = portfolioWeights[i] * portfolioWeights[j];
      weightedSumCorr += correlations[i][j] * weight;
      weightSum += weight;
    }
  }
  
  const weightedAvgCorrelation = weightSum > 0 ? weightedSumCorr / weightSum : 0;
  
  // Calculate portfolio effective number
  let sumSquaredWeights = 0;
  for (let i = 0; i < n; i++) {
    sumSquaredWeights += portfolioWeights[i] * portfolioWeights[i];
  }
  
  const effectiveN = 1 / sumSquaredWeights;
  
  // Calculate diversification ratio (simplified)
  const diversificationRatio = 1 - weightedAvgCorrelation;
  
  // Generate diversification scores
  const highDiversification = diversificationRatio > 0.7;
  const mediumDiversification = diversificationRatio > 0.4 && diversificationRatio <= 0.7;
  const lowDiversification = diversificationRatio <= 0.4;
  
  let diversificationLevel = 'low';
  if (highDiversification) diversificationLevel = 'high';
  else if (mediumDiversification) diversificationLevel = 'medium';
  
  return {
    averageCorrelation: avgCorrelation,
    weightedAverageCorrelation: weightedAvgCorrelation,
    effectiveN,
    diversificationRatio,
    diversificationLevel,
    numProducts: n
  };
};

/**
 * Identify clusters of highly correlated products
 * @param {Array} correlations - Correlation matrix
 * @param {Array} products - Product names
 * @param {number} threshold - Correlation threshold for clustering
 * @returns {Array} Clusters of products
 */
export const identifyCorrelationClusters = (correlations, products, threshold = 0.7) => {
  const n = correlations.length;
  const visited = Array(n).fill(false);
  const clusters = [];
  
  // DFS to find connected components
  const dfs = (node, cluster) => {
    visited[node] = true;
    cluster.push(node);
    
    for (let i = 0; i < n; i++) {
      if (!visited[i] && correlations[node][i] >= threshold) {
        dfs(i, cluster);
      }
    }
  };
  
  // Find all clusters
  for (let i = 0; i < n; i++) {
    if (!visited[i]) {
      const cluster = [];
      dfs(i, cluster);
      if (cluster.length > 1) {  // Only add clusters with more than one product
        clusters.push(cluster.map(idx => products[idx]));
      }
    }
  }
  
  return clusters;
};

/**
 * Find hedge candidates to reduce correlations
 * @param {Array} correlations - Correlation matrix
 * @param {Array} products - Product names
 * @param {Array} currentPositions - Current product positions
 * @returns {Array} Hedge candidates
 */
export const findHedgeCandidates = (correlations, products, currentPositions) => {
  if (!correlations || !products || products.length === 0) {
    return [];
  }
  
  const candidates = [];
  const currentProducts = currentPositions || products;
  
  // For each product in our current positions
  for (let i = 0; i < currentProducts.length; i++) {
    const product = currentProducts[i];
    const productIdx = products.indexOf(product);
    
    if (productIdx === -1) continue;
    
    // Find the product with the most negative correlation
    let bestHedgeIdx = -1;
    let bestCorrelation = 0;
    
    for (let j = 0; j < products.length; j++) {
      if (j !== productIdx && correlations[productIdx][j] < bestCorrelation) {
        bestCorrelation = correlations[productIdx][j];
        bestHedgeIdx = j;
      }
    }
    
    // If we found a good hedge candidate
    if (bestHedgeIdx !== -1 && bestCorrelation < -0.3) {
      candidates.push({
        product,
        hedge: products[bestHedgeIdx],
        correlation: bestCorrelation,
        potentialReduction: (1 - bestCorrelation) / 2 * 100
      });
    }
  }
  
  // Sort by potential reduction
  candidates.sort((a, b) => b.potentialReduction - a.potentialReduction);
  
  return candidates;
};