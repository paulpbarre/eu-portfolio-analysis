#!/bin/bash
# Fix dependency installation issues

# Remove node_modules and package-lock.json
rm -rf node_modules
rm package-lock.json

# Clean npm cache
npm cache clean --force

# Reinstall dependencies
npm install