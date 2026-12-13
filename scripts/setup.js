import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

function randomHex(bytes = 32) {
  return crypto.randomBytes(bytes).toString('hex');
}

function generatePassword(length = 14) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
  let out = '';
  const bytes = crypto.randomBytes(length);
  for (let i = 0; i < length; i++) {
    out += chars[bytes[i] % chars.length];
  }
  return out;
}

function ensureEnvFile(examplePath, targetPath, replacements) {
  if (fs.existsSync(targetPath)) {
    console.log(`[setup] Keeping existing ${path.relative(rootDir, targetPath)}`);
    return;
  }
  let content = fs.readFileSync(examplePath, 'utf8');
  for (const [key, value] of Object.entries(replacements)) {
    const regex = new RegExp(`^${key}=.*$`, 'm');
    if (regex.test(content)) {
      content = content.replace(regex, `${key}=${value}`);
    } else {
      content += `\n${key}=${value}`;
    }
  }
  fs.writeFileSync(targetPath, content, 'utf8');
  console.log(`[setup] Created ${path.relative(rootDir, targetPath)}`);
}

const jwtSecret = randomHex(32);
const jwtRefreshSecret = randomHex(32);
const demoPassword = process.env.MAIN_PRESIDENT_PASSWORD || generatePassword(14);

ensureEnvFile(
  path.join(rootDir, 'server', '.env.example'),
  path.join(rootDir, 'server', '.env'),
  {
    JWT_SECRET: jwtSecret,
    JWT_REFRESH_SECRET: jwtRefreshSecret,
    MAIN_PRESIDENT_PASSWORD: demoPassword,
  }
);

ensureEnvFile(
  path.join(rootDir, 'client', '.env.example'),
  path.join(rootDir, 'client', '.env'),
  {}
);

ensureEnvFile(
  path.join(rootDir, '.env.example'),
  path.join(rootDir, '.env'),
  {
    JWT_SECRET: jwtSecret,
    JWT_REFRESH_SECRET: jwtRefreshSecret,
    MAIN_PRESIDENT_PASSWORD: demoPassword,
  }
);

const uploadsDir = path.join(rootDir, 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
console.log('[setup] Environment setup complete.');
