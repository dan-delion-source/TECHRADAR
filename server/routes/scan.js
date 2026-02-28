const express = require('express');
const router = express.Router();

const { fetchPageInfo } = require('../services/fetcher');
const { matchTechnologies, auditSecurityHeaders, getSslInfo } = require('../services/fingerprint');
const { resolveAll } = require('../services/dns');
const { scanPorts } = require('../services/portscanner');
const { geolocate } = require('../services/geolocation');
const fs = require('fs');
const path = require('path');

// Try to load DB if exists
let technologiesDb = null;
try {
    technologiesDb = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/technologies.json'), 'utf-8'));
} catch (e) {
    console.log('No technologies.json DB found. Continuing with purely heuristic matching.');
}

router.post('/', async (req, res) => {
    let { url } = req.body;

    if (!url) {
        return res.status(400).json({ error: 'URL is required' });
    }

    // Add protocol if missing
    if (!url.startsWith('http://') && !url.startsWith('https://')) {
        url = 'https://' + url;
    }

    let parsedUrl;
    try {
        parsedUrl = new URL(url);
    } catch {
        return res.status(400).json({ error: 'Invalid URL format' });
    }

    // Server-sent events setup
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    const sendEvent = (event, data) => {
        res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    const finalReport = {};

    try {
        // Step 1: DNS and IP
        sendEvent('status', '→ Resolving DNS...');
        const dnsResult = await resolveAll(parsedUrl.hostname);

        finalReport.dns = dnsResult.records;

        // Step 2: Parallel fetch, IP geo, SSL, Ports
        sendEvent('status', '→ Fetching target headers and scanning IP...');

        const promises = [];

        // Page Info
        promises.push(
            fetchPageInfo(url).then(pageInfo => {
                sendEvent('status', '→ Analyzing HTML fingerprints...');
                finalReport.general = {
                    finalUrl: pageInfo.url,
                    statusCode: pageInfo.status,
                    responseTime: pageInfo.responseTime,
                    title: pageInfo.title,
                    description: pageInfo.description,
                    favicon: pageInfo.favicon
                };
                finalReport.headers = pageInfo.headers;

                finalReport.technologies = matchTechnologies(pageInfo, technologiesDb);
                finalReport.security = auditSecurityHeaders(pageInfo.headers);
            }).catch(e => {
                finalReport.generalError = e.message;
            })
        );

        // Geolocation
        promises.push(
            geolocate(dnsResult.ip).then(geo => {
                sendEvent('status', '→ Geolocating IP address...');
                finalReport.geolocation = geo;
            }).catch(e => {
                finalReport.geoError = e.message;
            })
        );

        // Port Scanner
        promises.push(
            scanPorts(dnsResult.ip).then(ports => {
                sendEvent('status', '→ Scanning ports...');
                finalReport.ports = ports;
            }).catch(e => {
                finalReport.portsError = e.message;
            })
        );

        // SSL Info (only if https or port 443 assumed)
        promises.push(
            getSslInfo(parsedUrl.hostname).then(ssl => {
                finalReport.ssl = ssl;
            }).catch(e => {
                finalReport.sslError = e.message;
            })
        );

        await Promise.allSettled(promises);

        sendEvent('status', '→ Compiling intelligence report...');
        sendEvent('complete', finalReport);

    } catch (e) {
        sendEvent('error', { message: e.message });
    } finally {
        res.end();
    }
});

module.exports = router;
