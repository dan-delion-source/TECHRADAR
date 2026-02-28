# TECHRADAR // Web Technology Intelligence Scanner

TECHRADAR is a powerful, cyberpunk-themed web technology fingerprinting and intelligence gathering tool. It performs comprehensive analyses of target web applications, collecting data such as DNS records, open TCP ports, software technologies in use, geolocation information, and HTTP security headers. 

⚠️ **Disclaimer:** This tool is for security research and educational purposes only. Do not scan targets without authorization.

## Features

- **Technology Fingerprinting:** Detects frameworks, libraries, web servers, CDNs, tag managers, and more by analyzing HTTP headers, HTML DOM structures, and metadata.
- **Network Intelligence & DNS:** Resolves `A`, `AAAA`, `MX`, `TXT`, `NS`, and `CNAME` records to expose the underlying infrastructure footprint.
- **Port Scanning:** Performs non-intrusive heuristic port scanning on the target to identify common open services (e.g., HTTP, HTTPS, SSH, FTP, Database ports).
- **IP Geolocation:** Pinpoints the origin location of the host server using IP data, displaying it automatically on an interactive map.
- **SSL/TLS Auditing:** Inspects the live SSL certificate to report to the user the issuer, TLS version, and the days remaining until expiration.
- **Security Headers Audit:** Grades the target's security posture by checking for crucial HTTP security headers like `HSTS`, `CSP`, `X-Frame-Options`, and `Referrer-Policy`.
- **Dynamic SSE Streaming Interface:** The entire scanning process is streamed to the browser in real-time using Server-Sent Events (SSE) inside a retro hacker-style terminal.

## How It Works

The backend is built with **Node.js** and **Express.js**, providing an asynchronous scanning pipeline. When a scan is initiated:
1. **Resolution:** DNS information is obtained first to discover the final IP address.
2. **Parallel Operations:** Port scanning, SSL certificate validation, geolocation lookups, and HTML fingerprinting happen concurrently using `Promise.allSettled`.
3. **Fingerprinting Algorithm:** The engine fetches the page data (incorporating `Axios` and intelligently falling back to `Puppeteer` if SPA or bot protection is suspected). It runs regular expression heuristics against a vast `technologies.json` signature database.
4. **Streaming:** Results emit step-by-step progress signals down to the UI over an SSE stream so the user doesn't have to wait for the entire process to finish blindly.

The frontend is a lightweight Vanilla JS and CSS implementation built specifically to evoke a "hacker/cyberpunk" aesthetic using custom glow effects, grid layouts, and animated sweeps.

---

## 🚀 Installation & Usage

### Prerequisites
- [Node.js](https://nodejs.org/) (v16.x or newer recommended)
- [Git](https://git-scm.com/)

### 1. Clone the Repository
Clone the repository to your local machine:
```bash
git clone https://github.com/dan-delion-source/TECHRADAR.git
cd TECHRADAR
```

### 2. Install Dependencies
Install all required Node.js libraries, including Puppeteer and Express:
```bash
npm install
```

*(Note: Puppeteer may take a few moments to download the local Chromium binary).*

### 3. Run the Development Server
Start the Express server using the following command:
```bash
npm run dev
```
You should see: `Radar scanning on port 3000...`

### 4. Open the Interface
Open your favorite web browser and navigate to:
**[http://localhost:3000](http://localhost:3000)**

Enter a target URL (e.g., `example.com`), press Enter, and watch the terminal stream the live intelligence gathering process before visualizing the final report on the dashboard!

---

*For educational purposes. Built by Dan Delion.*
