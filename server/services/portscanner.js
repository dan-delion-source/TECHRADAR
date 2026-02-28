const net = require('net');
const axios = require('axios');

const COMMON_PORTS = {
    21: 'FTP', 22: 'SSH', 23: 'Telnet', 25: 'SMTP', 53: 'DNS',
    80: 'HTTP', 110: 'POP3', 143: 'IMAP', 443: 'HTTPS',
    445: 'SMB', 587: 'SMTP TLS', 993: 'IMAPS', 3306: 'MySQL',
    3389: 'RDP', 5432: 'PostgreSQL', 6379: 'Redis',
    8080: 'Alt HTTP', 8443: 'Alt HTTPS', 27017: 'MongoDB'
};

const scanPort = (ip, port) => {
    return new Promise((resolve) => {
        const socket = new net.Socket();
        socket.setTimeout(2000); // 2 second timeout per port

        socket.on('connect', () => {
            socket.destroy();
            resolve({ port, open: true, service: COMMON_PORTS[port] });
        });

        socket.on('timeout', () => {
            socket.destroy();
            resolve({ port, open: false, service: COMMON_PORTS[port] });
        });

        socket.on('error', () => {
            resolve({ port, open: false, service: COMMON_PORTS[port] });
        });

        socket.connect(port, ip);
    });
};

const scanAllPortsTCP = async (ip) => {
    const promises = Object.keys(COMMON_PORTS).map(port => scanPort(ip, parseInt(port)));

    // Global max timeout of 15 seconds to be safe
    const timeoutPromise = new Promise(resolve => setTimeout(() => resolve('timeout'), 15000));
    const results = await Promise.race([Promise.all(promises), timeoutPromise]);

    if (results === 'timeout') {
        // Return whatever partial results we can or just empty if timeout triggers first
        // Actually Promise.race here will just return 'timeout' if it hits 15s.
        // Since per port timeout is 2s, it shouldn't hit 15s.
        return [];
    }

    return results.filter(r => r.open);
};

const getShodanData = async (ip) => {
    const key = process.env.SHODAN_API_KEY;
    if (!key) return null;

    try {
        const resp = await axios.get(`https://api.shodan.io/shodan/host/${ip}?key=${key}`, { timeout: 8000 });
        const data = resp.data;

        // Map shodan open ports to our expected format
        const ports = (data.ports || []).map(p => ({
            port: p,
            open: true,
            service: COMMON_PORTS[p] || 'Unknown',
            banner: 'Banner available on Shodan'
        }));

        return {
            ports,
            hostnames: data.hostnames,
            os: data.os,
            cves: data.vulns || [] // List of CVEs
        };
    } catch (e) {
        console.warn('Shodan API failed or rate limited. Falling back to TCP.');
        return null;
    }
};

const scanPorts = async (ip) => {
    const shodanData = await getShodanData(ip);
    if (shodanData) {
        return shodanData; // Rich results from shodan
    }

    // Fallback back to TCP connect scan
    const openPorts = await scanAllPortsTCP(ip);
    return { ports: openPorts, fromTCP: true };
};

module.exports = { scanPorts };
