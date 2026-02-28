const fs = require('fs');
const path = require('path');

const srcDir = '/tmp/webappanalyzer/src/technologies';
const outPath = path.join(__dirname, 'technologies.json');

const files = fs.readdirSync(srcDir).filter(f => f.endsWith('.json') && f !== '_.json');

let combinedDb = {};

for (const file of files) {
    try {
        const data = JSON.parse(fs.readFileSync(path.join(srcDir, file), 'utf-8'));
        // Wappalyzer's format relies on a single object with tech names as keys
        Object.assign(combinedDb, data);
    } catch (e) {
        console.error(`Error processing ${file}: ${e.message}`);
    }
}

fs.writeFileSync(outPath, JSON.stringify(combinedDb, null, 2));
console.log(`Combined DB written with ${Object.keys(combinedDb).length} technologies to ${outPath}`);
