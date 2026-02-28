const axios = require('axios');
const NodeCache = require('node-cache');

// LRU cache with 1-hour TTL
const geoCache = new NodeCache({ stdTTL: 3600, checkperiod: 600 });

const geolocate = async (ip) => {
    try {
        if (geoCache.has(ip)) {
            return geoCache.get(ip);
        }

        let data;
        try {
            const resp = await axios.get(`http://ip-api.com/json/${ip}`, { timeout: 5000 });
            data = resp.data;
            if (data.status !== 'success') throw new Error('ip-api failed');
        } catch (e) {
            // Backup API
            const resp = await axios.get(`https://ipapi.co/${ip}/json/`, { timeout: 5000 });
            data = resp.data;
        }

        const result = {
            ip,
            country: data.country || data.country_name,
            region: data.region,
            city: data.city,
            lat: data.lat || data.latitude,
            lon: data.lon || data.longitude,
            isp: data.isp || data.org,
            asn: data.as || data.asn,
            timezone: data.timezone
        };
        geoCache.set(ip, result);
        return result;
    } catch (e) {
        return null; // Don't crash on failure
    }
};

module.exports = { geolocate };
