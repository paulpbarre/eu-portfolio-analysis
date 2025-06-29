import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { exec } from 'child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export function manifestApi() {
  return {
    name: 'manifest-api',
    
    configureServer(server) {
      server.middlewares.use('/api/update-manifest', (req, res, next) => {
        if (req.method === 'POST') {
          // Run the update script
          const scriptPath = path.join(__dirname, 'scripts', 'auto-update-positions.cjs');
          
          exec(`node "${scriptPath}"`, (error, stdout, stderr) => {
            res.setHeader('Content-Type', 'application/json');
            
            if (error) {
              console.error('Error running update script:', error);
              res.statusCode = 500;
              res.end(JSON.stringify({
                success: false,
                error: error.message,
                stderr: stderr
              }));
              return;
            }
            
            res.statusCode = 200;
            res.end(JSON.stringify({
              success: true,
              output: stdout,
              message: 'Manifest updated successfully'
            }));
          });
        } else {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: 'Method not allowed' }));
        }
      });
    }
  };
}