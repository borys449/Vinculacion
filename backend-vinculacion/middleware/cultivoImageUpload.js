const multer = require('multer');

const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, callback) => {
    if (!allowedTypes.has(file.mimetype)) {
      return callback(new Error('La imagen debe estar en formato JPG, PNG o WebP'));
    }
    callback(null, true);
  },
});

const signatureIsValid = (file) => {
  const buffer = file.buffer;
  if (file.mimetype === 'image/jpeg') return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (file.mimetype === 'image/png') return buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (file.mimetype === 'image/webp') return buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP';
  return false;
};

module.exports = (req, res, next) => {
  upload.single('imagen')(req, res, (error) => {
    if (error) {
      return res.status(error.code === 'LIMIT_FILE_SIZE' ? 413 : 400).json({ success: false, message: error.message });
    }
    if (!req.file) return res.status(400).json({ success: false, message: 'Debe seleccionar una imagen' });
    if (!signatureIsValid(req.file)) {
      return res.status(400).json({ success: false, message: 'El archivo no contiene una imagen JPG, PNG o WebP válida' });
    }
    next();
  });
};
