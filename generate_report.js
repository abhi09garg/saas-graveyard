// generate_report.js
// Usage: node generate_report.js data.json out.pdf

const fs = require('fs');
const path = require('path');
const ejs = require('ejs');
const puppeteer = require('puppeteer');

async function generateReport(dataPath, outPdfPath) {
  const data = JSON.parse(fs.readFileSync(dataPath, 'utf8'));
  const templatePath = path.join(__dirname, 'templates', 'report.ejs');
  const template = fs.readFileSync(templatePath, 'utf8');
  const html = ejs.render(template, data);

  const browser = await puppeteer.launch({ args: ['--no-sandbox', '--disable-setuid-sandbox'] });
  const page = await browser.newPage();
  await page.setContent(html, { waitUntil: 'networkidle0' });
  await page.pdf({
    path: outPdfPath,
    format: 'A4',
    printBackground: true,
    margin: { top: '20mm', bottom: '20mm', left: '12mm', right: '12mm' }
  });
  await browser.close();
  console.log('PDF generated:', outPdfPath);
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.length < 2) {
    console.error('Usage: node generate_report.js <data.json> <out.pdf>');
    process.exit(1);
  }
  const [dataPath, outPdfPath] = args;
  generateReport(dataPath, outPdfPath).catch(err => {
    console.error(err);
    process.exit(1);
  });
}
