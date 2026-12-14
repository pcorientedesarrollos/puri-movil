const fs = require('fs');
const os = require('os');
const { spawn } = require('child_process');

const API_PORT = process.env.API_PORT || '3001';
const forcedIp = process.env.EXPO_LAN_IP;

function getLanIps() {
  const interfaces = os.networkInterfaces();

  return Object.entries(interfaces)
    .flatMap(([name, addresses = []]) =>
      addresses
        .filter((address) => address.family === 'IPv4' && !address.internal)
        .map((address) => ({
          name,
          address: address.address,
          score: scoreInterface(name, address.address),
        }))
    )
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);
}

function scoreInterface(name, address) {
  const lowerName = name.toLowerCase();

  if (
    lowerName.includes('virtual') ||
    lowerName.includes('vmware') ||
    lowerName.includes('vbox') ||
    lowerName.includes('bluetooth') ||
    lowerName.includes('docker') ||
    lowerName.includes('wsl') ||
    lowerName.includes('vethernet') ||
    address.startsWith('169.254.') ||
    address.startsWith('192.168.56.')
  ) {
    return 0;
  }

  let score = 1;

  if (address.startsWith('192.168.')) score += 30;
  if (address.startsWith('10.')) score += 20;
  if (address.startsWith('172.')) score += 10;
  if (lowerName.includes('wi-fi') || lowerName.includes('wifi')) score += 20;
  if (lowerName.includes('ethernet')) score += 10;

  return score;
}

const lanIps = getLanIps();
const selectedIp = forcedIp || lanIps[0]?.address;

if (!selectedIp) {
  console.error('No pude detectar una IP LAN. Puedes forzarla con EXPO_LAN_IP=TU_IP.');
  process.exit(1);
}

const apiUrl = `http://${selectedIp}:${API_PORT}`;
fs.writeFileSync('.env.local', `EXPO_PUBLIC_API_URL=${apiUrl}${os.EOL}`);

console.log('');
console.log('========================================');
console.log(' Purifreze local start');
console.log('========================================');
if (lanIps.length > 0) {
  console.log('IPs detectadas:');
  lanIps.forEach((item) => {
    const marker = item.address === selectedIp ? '*' : '-';
    console.log(`${marker} ${item.address} (${item.name})`);
  });
}
if (forcedIp) {
  console.log(`IP forzada por EXPO_LAN_IP: ${forcedIp}`);
}
console.log(`API local: ${apiUrl}`);
console.log('Expo: iniciando en LAN con cache limpio...');
console.log('');

const expo =
  process.platform === 'win32'
    ? spawn('cmd.exe', ['/d', '/s', '/c', 'npx expo start --lan -c'], {
        stdio: 'inherit',
      })
    : spawn('npx', ['expo', 'start', '--lan', '-c'], {
        stdio: 'inherit',
      });

expo.on('exit', (code) => {
  process.exit(code ?? 0);
});
