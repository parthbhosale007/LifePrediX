const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');

const OUT_DIR = 'C:\\Users\\Parth\\.gemini\\antigravity\\brain\\524da46f-cd08-4190-8663-e236289c572a\\screens';
if (!fs.existsSync(OUT_DIR)) {
  fs.mkdirSync(OUT_DIR, { recursive: true });
}

async function capture() {
  console.log('[*] Launching Chrome at C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe...');
  const browser = await puppeteer.launch({
    executablePath: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--window-size=1440,900']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  console.log('[*] Navigating to http://127.0.0.1:5173 ...');
  await page.goto('http://127.0.0.1:5173', { waitUntil: 'networkidle0' });

  // 1. Fleet Overview
  console.log('[*] Capturing Fleet Overview...');
  await new Promise(r => setTimeout(r, 2000));
  await page.screenshot({ path: path.join(OUT_DIR, 'screenshot_fleet_1440px.png') });

  // Helper to click tabs by index
  async function selectTabByIndex(idx, name, waitMs = 2500) {
    console.log(`[*] Clicking tab ${idx}: ${name}...`);
    const buttons = await page.$$('header nav button');
    if (buttons[idx]) {
      await buttons[idx].click();
      await new Promise(r => setTimeout(r, waitMs));
      return true;
    }
    throw new Error(`Button index ${idx} not found`);
  }

  // 2. Predict Drive Life (Analyze)
  await selectTabByIndex(1, 'Predict Drive Life', 3000);
  await page.screenshot({ path: path.join(OUT_DIR, 'screenshot_analyze_1440px.png') });

  // 3. Drive Telemetry
  await selectTabByIndex(2, 'Drive Telemetry', 6000);
  await page.screenshot({ path: path.join(OUT_DIR, 'screenshot_drive_1440px.png') });

  // 4. Model Insights
  await selectTabByIndex(3, 'Model Insights', 3000);
  await page.screenshot({ path: path.join(OUT_DIR, 'screenshot_model_1440px.png') });

  await browser.close();
  console.log('[OK] All primary dashboard screenshots captured at 1440px successfully in:', OUT_DIR);
}

capture().catch(err => {
  console.error('[!] Capture failed:', err);
  process.exit(1);
});

