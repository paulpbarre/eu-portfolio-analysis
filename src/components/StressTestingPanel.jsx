import React, { useState, useEffect } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from './ui/card';
import { BarChart, Bar, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { calculateStressScenarios, getPredefinedStressScenarios } from '../utils/riskMetrics';

const StressTestingPanel = ({ greekProfile, positions }) => {
  const [scenarios, setScenarios] = useState(getPredefinedStressScenarios());
  const [customScenario, setCustomScenario] = useState({ 
    name: "Custom", 
    priceMove: 0, 
    volMove: 0, 
    timeMove: 1 
  });
  const [stressResults, setStressResults] = useState([]);
  const [showBreakdown, setShowBreakdown] = useState(false);
  
  useEffect(() => {
    if (greekProfile) {
      const results = calculateStressScenarios(greekProfile, scenarios);
      setStressResults(results);
    }
  }, [greekProfile, scenarios]);
  
  const addCustomScenario = () => {
    // Add the custom scenario to the list
    const newScenarios = [...scenarios, { ...customScenario }];
    setScenarios(newScenarios);
    
    // Reset the custom scenario form
    setCustomScenario({ 
      name: `Custom ${scenarios.length + 1}`, 
      priceMove: 0, 
      volMove: 0, 
      timeMove: 1 
    });
  };
  
  const resetToDefaultScenarios = () => {
    setScenarios(getPredefinedStressScenarios());
  };
  
  const handleCustomScenarioChange = (e) => {
    const { name, value } = e.target;
    setCustomScenario(prev => ({
      ...prev,
      [name]: name === 'name' ? value : parseFloat(value)
    }));
  };
  
  const getSeverityColor = (impact) => {
    if (impact < -10) return "#ef4444"; // Red for severe negative
    if (impact < -5) return "#f97316"; // Orange for moderate negative
    if (impact < 0) return "#eab308"; // Yellow for slight negative
    if (impact < 5) return "#22c55e"; // Green for slight positive
    return "#16a34a"; // Dark green for strong positive
  };
  
  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle className="flex justify-between items-center">
          <span>Portfolio Stress Testing</span>
          <div className="flex space-x-2">
            <button 
              onClick={() => setShowBreakdown(!showBreakdown)}
              className="px-2 py-1 text-xs rounded bg-blue-100 text-blue-800"
            >
              {showBreakdown ? "Hide Breakdown" : "Show Breakdown"}
            </button>
            <button 
              onClick={resetToDefaultScenarios}
              className="px-2 py-1 text-xs rounded bg-gray-100 text-gray-800"
            >
              Reset Scenarios
            </button>
          </div>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Main stress test results chart */}
          <div className="lg:col-span-2">
            <h3 className="text-lg font-semibold mb-4">Scenario Impact Analysis</h3>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                {showBreakdown ? (
                  <BarChart
                    data={stressResults}
                    stackOffset="sign"
                    margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis label={{ value: 'P&L Impact', angle: -90, position: 'insideLeft' }} />
                    <Tooltip formatter={(value) => value.toFixed(2)} />
                    <Legend />
                    <Bar dataKey="deltaImpact" name="Delta" fill="#3b82f6" stackId="stack" />
                    <Bar dataKey="gammaImpact" name="Gamma" fill="#22c55e" stackId="stack" />
                    <Bar dataKey="vegaImpact" name="Vega" fill="#8b5cf6" stackId="stack" />
                    <Bar dataKey="thetaImpact" name="Theta" fill="#ef4444" stackId="stack" />
                  </BarChart>
                ) : (
                  <BarChart
                    data={stressResults}
                    margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="name" />
                    <YAxis label={{ value: 'P&L Impact', angle: -90, position: 'insideLeft' }} />
                    <Tooltip formatter={(value) => value.toFixed(2)} />
                    <Legend />
                    <Bar 
                      dataKey="totalImpact" 
                      name="Total P&L Impact" 
                      fill={(entry) => getSeverityColor(entry.totalImpact)}
                    />
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>
          </div>
          
          {/* Custom scenario builder */}
          <div className="lg:col-span-1">
            <h3 className="text-lg font-semibold mb-4">Create Custom Scenario</h3>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">Scenario Name</label>
                <input 
                  type="text" 
                  name="name"
                  value={customScenario.name}
                  onChange={handleCustomScenarioChange}
                  className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm"
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Price Move (%)
                </label>
                <input 
                  type="number" 
                  name="priceMove"
                  value={customScenario.priceMove}
                  onChange={handleCustomScenarioChange}
                  className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm"
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Volatility Move (%)
                </label>
                <input 
                  type="number" 
                  name="volMove"
                  value={customScenario.volMove}
                  onChange={handleCustomScenarioChange}
                  className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm"
                />
              </div>
              
              <div>
                <label className="block text-sm font-medium text-gray-700">
                  Days Forward
                </label>
                <input 
                  type="number" 
                  name="timeMove"
                  value={customScenario.timeMove}
                  onChange={handleCustomScenarioChange}
                  className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md shadow-sm"
                />
              </div>
              
              <button
                onClick={addCustomScenario}
                className="w-full py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700"
              >
                Add Scenario
              </button>
            </div>
          </div>
          
          {/* Scenario details table */}
          <div className="lg:col-span-3">
            <h3 className="text-lg font-semibold mb-4">Scenario Details</h3>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Scenario</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Price Move</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Vol Move</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Days</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Delta</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Gamma</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Vega</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Theta</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">Total</th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-200">
                  {stressResults.map((result, idx) => (
                    <tr key={idx}>
                      <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900">{result.name}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{result.priceMove}%</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{result.volMove}%</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{result.timeMove}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{result.deltaImpact.toFixed(2)}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{result.gammaImpact.toFixed(2)}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{result.vegaImpact.toFixed(2)}</td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">{result.thetaImpact.toFixed(2)}</td>
                      <td className={`px-6 py-4 whitespace-nowrap text-sm font-medium ${result.totalImpact < 0 ? 'text-red-600' : 'text-green-600'}`}>
                        {result.totalImpact.toFixed(2)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
};

export default StressTestingPanel;