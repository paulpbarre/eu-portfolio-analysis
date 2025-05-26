import React from 'react';

/**
 * Print Styles component for PDF export
 * This adds a style element with print-specific CSS rules
 */
export const PrintStyles = () => {
  return (
    <style type="text/css">
      {`
        @media print {
          /* General print styles */
          @page {
            margin: 0.5in;
            size: 12in 18in landscape;
          }
          
          body {
            font-family: Arial, sans-serif;
            color: #333;
          }
          
          /* Page breaks */
          .pagebreak {
            clear: both;
            page-break-after: always;
            break-after: page;
            height: 0;
            visibility: hidden;
          }
          
          /* Ensure section headers stay with their content */
          .portfolio-section {
            page-break-inside: avoid;
            break-inside: avoid;
          }
          
          /* Make sure table headers print on each page */
          thead {
            display: table-header-group;
          }
          
          tbody {
            page-break-inside: avoid;
            break-inside: avoid-page;
          }
          
          /* Hide non-essential UI elements for print */
          button, .print-hide {
            display: none !important;
          }
          
          /* Better contrast for print */
          .bg-gray-50, .bg-gray-100, .bg-white {
            background-color: white !important;
          }
          
          /* Better borders for print */
          table {
            border-collapse: collapse;
          }
          
          th, td {
            border: 1px solid #ddd;
          }
          
          /* Page number */
          .print-footer {
            position: fixed;
            bottom: 0.5in;
            right: 0.5in;
            font-size: 9pt;
            color: #666;
          }

          /* Better table appearance */
          table {
            width: 100%;
            margin-bottom: 1rem;
          }

          th {
            background-color: #f0f0f0 !important;
            font-weight: bold;
          }

          /* Better contrast for green/red values */
          .text-green-600, .text-green-700 {
            color: #006400 !important;
          }

          .text-red-600 {
            color: #8b0000 !important;
          }
        }
      `}
    </style>
  );
};

export default PrintStyles;