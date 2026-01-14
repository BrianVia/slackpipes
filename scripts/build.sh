#!/bin/bash
set -e

echo "=== Building SlackPipes Site ==="

# Build Astro marketing site
echo ""
echo "Building Astro marketing site..."
cd marketing
npm install
npm run build
cd ..

# Build React dashboard
echo ""
echo "Building React dashboard..."
cd dashboard
npm install
npm run build
cd ..

# Combine outputs
echo ""
echo "Combining outputs..."
rm -rf dist
mkdir -p dist

# Copy Astro output (serves as base)
cp -r marketing/dist/* dist/

# Copy React SPA into /dashboard subdirectory
mkdir -p dist/dashboard
cp -r dashboard/dist/* dist/dashboard/

echo ""
echo "=== Build complete! ==="
echo "Output directory: ./dist"
echo ""
echo "To preview locally: npx wrangler pages dev dist"
echo "To deploy: npx wrangler pages deploy dist --project-name slackpipes"
