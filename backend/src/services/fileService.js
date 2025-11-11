import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dataDir = path.join(__dirname, '../data');

const ensureDataDir = async () => {
  try {
    await fs.access(dataDir);
  } catch {
    await fs.mkdir(dataDir, { recursive: true });
  }
};

const getFilePath = (filename) => path.join(dataDir, filename);

export const readJSON = async (filename) => {
  await ensureDataDir();
  try {
    const filePath = getFilePath(filename);
    const data = await fs.readFile(filePath, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    // Return empty array/object if file doesn't exist
    if (filename.includes('.json')) {
      return filename === 'users.json' ? [] : {};
    }
    return {};
  }
};

export const writeJSON = async (filename, data) => {
  await ensureDataDir();
  const filePath = getFilePath(filename);
  await fs.writeFile(filePath, JSON.stringify(data, null, 2));
};