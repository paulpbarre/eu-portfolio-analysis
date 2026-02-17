import React, { createContext, useContext, useState } from 'react';

const TabsContext = createContext({
  selectedTab: '',
  setSelectedTab: () => {},
});

const Tabs = ({ defaultValue, className, children }) => {
  const [selectedTab, setSelectedTab] = useState(defaultValue);

  return (
    <TabsContext.Provider value={{ selectedTab, setSelectedTab }}>
      <div className={className}>{children}</div>
    </TabsContext.Provider>
  );
};

const TabsList = ({ children, className }) => {
  return (
    <div className={`inline-flex h-10 items-center justify-center rounded-md bg-gray-100 p-1 ${className || ''}`}>
      {children}
    </div>
  );
};

const TabsTrigger = ({ value, children, className }) => {
  const { selectedTab, setSelectedTab } = useContext(TabsContext);
  const isSelected = selectedTab === value;

  return (
    <button
      className={`inline-flex items-center justify-center whitespace-nowrap rounded-sm px-3 py-1.5 text-sm font-medium transition-all 
        ${isSelected ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-900'} 
        ${className || ''}`}
      onClick={() => setSelectedTab(value)}
    >
      {children}
    </button>
  );
};

const TabsContent = ({ value, children, className, forceMount = false }) => {
  const { selectedTab } = useContext(TabsContext);
  const isSelected = selectedTab === value;

  // If not selected and not forced to mount, return null
  if (!isSelected && !forceMount) return null;

  return (
    <div
      className={`mt-2 ${className || ''}`}
      data-state={isSelected ? 'active' : 'inactive'}
      style={!isSelected && forceMount ? {} : {}}
    >
      {children}
    </div>
  );
};

export { Tabs, TabsList, TabsTrigger, TabsContent };