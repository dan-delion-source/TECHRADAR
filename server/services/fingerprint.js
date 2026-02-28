const cheerio = require('cheerio');
const tls = require('tls');

const matchTechnologies = (pageInfo, db) => {
    const { html, headers, url } = pageInfo;
    const $ = cheerio.load(html || '');

    const detected = {};

    const addTech = (name, confidence, reason) => {
        if (!detected[name] || detected[name].confidence < confidence) {
            detected[name] = { name, confidence, reason };
        }
    };

    // 1. HEADERS CHECK
    const xPoweredBy = (headers['x-powered-by'] || '').toLowerCase();
    if (xPoweredBy.includes('php')) addTech('PHP', 95, 'Header x-powered-by');
    if (xPoweredBy.includes('asp.net')) addTech('.NET', 95, 'Header x-powered-by');
    if (xPoweredBy.includes('express')) addTech('Express', 95, 'Header x-powered-by');

    const serverHeader = (headers['server'] || '').toLowerCase();
    if (serverHeader.includes('nginx')) addTech('Nginx', 95, 'Header server');
    else if (serverHeader.includes('apache')) addTech('Apache', 95, 'Header server');
    else if (serverHeader.includes('cloudflare')) addTech('Cloudflare', 95, 'Header server');
    else if (serverHeader.includes('amazons3') || serverHeader.includes('awselb')) addTech('AWS', 95, 'Header server');
    else if (serverHeader.includes('caddy')) addTech('Caddy', 95, 'Header server');
    else if (serverHeader.includes('iis')) addTech('IIS', 95, 'Header server');

    if (headers['cf-ray']) addTech('Cloudflare', 95, 'cf-ray header');
    if (headers['x-amz-cf-id']) addTech('AWS CloudFront', 95, 'x-amz-cf-id header');
    if ((headers['x-served-by'] || '').includes('cache-')) addTech('Fastly', 95, 'x-served-by cache header');
    if ((headers['x-cache'] || '').includes('hit')) addTech('Caching Layer', 80, 'x-cache hit');

    const setCookie = headers['set-cookie'] ?
        (Array.isArray(headers['set-cookie']) ? headers['set-cookie'].join('; ') : headers['set-cookie'])
        : '';
    if (setCookie.includes('PHPSESSID')) addTech('PHP', 95, 'PHPSESSID cookie');
    if (setCookie.includes('JSESSIONID')) addTech('Java', 95, 'JSESSIONID cookie');
    if (setCookie.includes('__stripe')) addTech('Stripe', 95, 'Stripe cookie');

    if (headers['www-authenticate']) addTech('HTTP Basic Auth', 95, 'www-authenticate header');

    // 2. HTML/DOM CHECK
    const generator = $('meta[name="generator"]').attr('content') || '';
    if (generator) {
        if (generator.toLowerCase().includes('wordpress')) addTech('WordPress', 99, 'Meta generator');
        else if (generator.toLowerCase().includes('drupal')) addTech('Drupal', 99, 'Meta generator');
        else if (generator.toLowerCase().includes('joomla')) addTech('Joomla', 99, 'Meta generator');
        else if (generator.toLowerCase().includes('ghost')) addTech('Ghost', 99, 'Meta generator');
        else if (generator.toLowerCase().includes('webflow')) addTech('Webflow', 99, 'Meta generator');
        else if (generator.toLowerCase().includes('wix')) addTech('Wix', 99, 'Meta generator');
    }

    if ($('[data-reactroot]').length > 0 || $('#__NEXT_DATA__').length > 0) addTech('React', 80, 'DOM pattern data-reactroot / NEXT_DATA');
    if ($('#__NEXT_DATA__').length > 0) addTech('Next.js', 80, 'DOM pattern NEXT_DATA');
    if ($('#__nuxt').length > 0 || $('#__vue_app__').length > 0) addTech('Vue.js', 80, 'DOM pattern nuxt / vue_app');
    if ($('div[ng-version], body[ng-version]').length > 0) addTech('Angular', 80, 'DOM pattern ng-version');

    // Scripts check
    $('script').each((i, el) => {
        const src = $(el).attr('src') || '';
        const text = $(el).html() || '';
        if (src.includes('wp-content/')) addTech('WordPress', 85, 'wp-content script');
        if (src.includes('Shopify.theme') || text.includes('Shopify.theme')) addTech('Shopify', 85, 'Shopify context');
        if (src.includes('/_next/')) addTech('Next.js', 85, 'Next.js script path');
        if (src.includes('/_nuxt/')) addTech('Nuxt.js', 85, 'Nuxt script path');
        if (src.includes('jquery')) addTech('jQuery', 85, 'jQuery script URL');
        if (src.includes('gtag(') || src.includes('google-analytics.com')) addTech('Google Analytics', 85, 'GA script URL');
        if (src.includes('gtm.js') || src.includes('googletagmanager.com')) addTech('Google Tag Manager', 85, 'GTM script URL');
    });

    $('link[href]').each((i, el) => {
        const href = $(el).attr('href') || '';
        if (href.includes('wp-content/')) addTech('WordPress', 85, 'wp-content link');
    });

    if ($('[class*="col-md-"], [class*="navbar-"]').length > 0) addTech('Bootstrap', 80, 'Bootstrap classes');
    if ($('[class*="bg-blue-"], [class*="flex-"]').length > 0) addTech('Tailwind CSS', 80, 'Tailwind classes');

    // DB JSON mapping (if provided for real categories)
    Object.values(detected).forEach(tech => {
        tech.category = 'Framework'; // default
        if (['PHP', '.NET', 'Java'].includes(tech.name)) tech.category = 'Language';
        if (['Nginx', 'Apache', 'Caddy', 'IIS'].includes(tech.name)) tech.category = 'Web Server';
        if (['Cloudflare', 'AWS CloudFront', 'Fastly'].includes(tech.name)) tech.category = 'CDN';
        if (['WordPress', 'Drupal', 'Joomla', 'Ghost', 'Webflow', 'Wix'].includes(tech.name)) tech.category = 'CMS';
        if (['Shopify', 'Magento'].includes(tech.name)) tech.category = 'E-commerce';
        if (['Google Analytics'].includes(tech.name)) tech.category = 'Analytics';
        if (['Google Tag Manager'].includes(tech.name)) tech.category = 'Tag Managers';
        if (['AWS'].includes(tech.name)) tech.category = 'Hosting';
    });

    return Object.values(detected);
};

// Security headers audit
const auditSecurityHeaders = (headers) => {
    const checks = {
        'strict-transport-security': { name: 'HSTS', expected: true },
        'content-security-policy': { name: 'CSP', expected: true },
        'x-frame-options': { name: 'X-Frame-Options', expected: true },
        'x-content-type-options': { name: 'X-Content-Type-Options', expected: true },
        'referrer-policy': { name: 'Referrer-Policy', expected: true },
        'permissions-policy': { name: 'Permissions-Policy', expected: true },
        'x-xss-protection': { name: 'X-XSS-Protection', expected: true },
    };

    let score = 100;
    const audit = [];

    for (const [key, info] of Object.entries(checks)) {
        const present = !!headers[key] || !!headers[key.toLowerCase()];
        if (!present) {
            score -= 15;
            audit.push({ name: info.name, present: false, severity: 'warning' });
        } else {
            audit.push({ name: info.name, present: true, severity: 'info' });
        }
    }

    score = Math.max(0, score);
    return { score, audit };
};

const getSslInfo = (hostname) => {
    return new Promise((resolve) => {
        const socket = tls.connect(443, hostname, { servername: hostname, rejectUnauthorized: false }, () => {
            const cert = socket.getPeerCertificate();
            const tlsVersion = socket.getProtocol();
            socket.destroy();

            if (!cert || Object.keys(cert).length === 0) {
                return resolve(null);
            }

            const validTo = new Date(cert.valid_to);
            const daysUntilExpiration = Math.floor((validTo - new Date()) / (1000 * 60 * 60 * 24));

            resolve({
                issuer: cert.issuer.O || cert.issuer.CN,
                expiry: cert.valid_to,
                daysUntilExpiration,
                tlsVersion,
                valid: daysUntilExpiration > 0,
                warning: daysUntilExpiration < 30
            });
        });
        socket.on('error', () => resolve(null));
        socket.setTimeout(3000, () => {
            socket.destroy();
            resolve(null);
        });
    });
};

module.exports = {
    matchTechnologies,
    auditSecurityHeaders,
    getSslInfo
};
