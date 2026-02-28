const dns = require('dns').promises;

const isPrivateIP = (ip) => {
    // 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, 127.0.0.0/8, ::1
    const parts = ip.split('.').map(Number);
    if (parts.length === 4) {
        if (parts[0] === 10) return true;
        if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
        if (parts[0] === 192 && parts[1] === 168) return true;
        if (parts[0] === 127) return true;
    }
    if (ip === '::1') return true;
    return false;
};

const resolveAll = async (domain) => {
    try {
        const addresses = await dns.resolve4(domain);
        if (!addresses || addresses.length === 0) {
            throw new Error('Could not resolve domain. Check the URL is correct.');
        }

        const ip = addresses[0];
        if (isPrivateIP(ip)) {
            throw new Error('Private/internal IPs cannot be scanned.');
        }

        const records = {
            A: addresses,
            AAAA: await dns.resolve6(domain).catch(() => []),
            MX: await dns.resolveMx(domain).catch(() => []),
            TXT: await dns.resolveTxt(domain).catch(() => []),
            NS: await dns.resolveNs(domain).catch(() => []),
            CNAME: await dns.resolveCname(domain).catch(() => [])
        };

        return { ip, records };
    } catch (e) {
        if (e.message.includes('Private')) throw e;
        throw new Error('Could not resolve domain. Check the URL is correct.');
    }
};

module.exports = {
    resolveAll
};
