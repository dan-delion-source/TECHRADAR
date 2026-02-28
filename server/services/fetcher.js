const axios = require('axios');
const puppeteer = require('puppeteer');
const https = require('https');
const cheerio = require('cheerio');

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

const fetchWithAxios = async (url) => {
    const startTime = Date.now();

    // 1-2 second random delay to help bypass basic bots
    await sleep(1000 + Math.random() * 1000);

    const agent = new https.Agent({ rejectUnauthorized: false }); // Allow bad certs

    const resp = await axios.get(url, {
        maxRedirects: 10,
        httpsAgent: agent,
        timeout: 10000, // 10s max for HTTP
        maxContentLength: 5 * 1024 * 1024, // 5MB limit
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.5',
            'Accept-Encoding': 'gzip, deflate, br'
        }
    });

    const responseTime = Date.now() - startTime;
    return {
        url: resp.request.res.responseUrl || url,
        status: resp.status,
        headers: resp.headers,
        html: resp.data,
        responseTime
    };
};

const fetchWithPuppeteer = async (url) => {
    const startTime = Date.now();

    let browser = null;
    try {
        browser = await puppeteer.launch({
            headless: 'new',
            args: ['--no-sandbox', '--disable-setuid-sandbox', '--ignore-certificate-errors']
        });

        const page = await browser.newPage();
        await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');

        let status = 200;
        let responseHeaders = {};

        page.on('response', response => {
            if (response.url() === url || response.url() === url + '/') {
                status = response.status();
                responseHeaders = response.headers();
            }
        });

        // 15 seconds timeout
        await page.goto(url, { waitUntil: 'networkidle2', timeout: 15000 });

        const html = await page.content();
        const finalUrl = page.url();
        const responseTime = Date.now() - startTime;

        await browser.close();

        return {
            url: finalUrl,
            status,
            headers: responseHeaders, // Might be partial compared to axios
            html,
            responseTime,
            puppeteerUsed: true
        };
    } catch (err) {
        if (browser) await browser.close();
        throw err;
    }
};

const extractMetaInfo = (html, finalUrl) => {
    const $ = cheerio.load(html);
    const title = $('title').text() || 'No Title Found';
    const description = $('meta[name="description"]').attr('content') || '';

    // Favicon could be shortcut icon, or icon
    let favicon = $('link[rel="shortcut icon"]').attr('href') || $('link[rel="icon"]').attr('href') || '/favicon.ico';

    try {
        if (favicon && !favicon.startsWith('http')) {
            favicon = new URL(favicon, finalUrl).toString();
        }
    } catch (e) {
        // Ignored
    }

    return { title, description, favicon };
};

const fetchPageInfo = async (url) => {
    let result = null;
    let errorMsg = null;
    let puppeteerFallback = false;

    try {
        const axiosResult = await fetchWithAxios(url);
        // Check for SPA (very small HTML)
        if (axiosResult.html.length < 500) {
            puppeteerFallback = true;
        } else {
            result = axiosResult;
        }
    } catch (err) {
        // 403 or 429 often means bot detection -> try puppeteer
        if (err.response && (err.response.status === 403 || err.response.status === 429)) {
            puppeteerFallback = true;
        } else if (err.code === 'ECONNRESET' || err.code === 'ETIMEDOUT') {
            puppeteerFallback = true;
        }
        else {
            errorMsg = err.message;
            if (err.response) {
                // Return what we got! SSL errors, etc.
                result = {
                    url: err.request.res.responseUrl || url,
                    status: err.response.status,
                    headers: err.response.headers,
                    html: err.response.data,
                    responseTime: 0
                };
            }
        }
    }

    if (puppeteerFallback) {
        try {
            console.log(`[Fetcher] Falling back to Puppeteer for ${url} ...`);
            result = await fetchWithPuppeteer(url);
        } catch (pwErr) {
            errorMsg = pwErr.message;
        }
    }

    if (!result && errorMsg) {
        throw new Error(`Failed to fetch URL: ${errorMsg}`);
    }

    if (result && result.html) {
        // Cap the HTML size to 500KB so we don't crash the cheerio parser later
        if (result.html.length > 500 * 1024) {
            result.html = result.html.substring(0, 500 * 1024);
        }
    }

    const meta = extractMetaInfo(result.html, result.url);

    return { ...result, ...meta };
};

module.exports = {
    fetchPageInfo
};
