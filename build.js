// Menyalin file web ke folder dist (dipakai Vercel dan Capacitor).
const fs = require('fs');
fs.mkdirSync('dist', { recursive: true });
for (const file of ['index.html', 'offline.html']) fs.copyFileSync(file, `dist/${file}`);
console.log('dist/ siap');
