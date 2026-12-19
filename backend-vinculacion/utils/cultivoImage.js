const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const imageDirectory = process.env.CULTIVO_IMAGE_DIR || path.join(__dirname, '..', 'uploads', 'cultivos');
const extensionsByMime = { 'image/jpeg': '.jpg', 'image/png': '.png', 'image/webp': '.webp' };

const saveCultivoImage = async (file) => {
  const extension = extensionsByMime[file.mimetype];
  if (!extension) throw new Error('Formato de imagen no permitido');
  await fs.mkdir(imageDirectory, { recursive: true });
  const filename = `${randomUUID()}${extension}`;
  await fs.writeFile(path.join(imageDirectory, filename), file.buffer, { flag: 'wx' });
  return filename;
};

const getCultivoImagePath = (filename) => {
  if (!filename || path.basename(filename) !== filename) return null;
  return path.join(imageDirectory, filename);
};

module.exports = { saveCultivoImage, getCultivoImagePath };
