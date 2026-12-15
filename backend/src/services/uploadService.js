import fs from 'fs/promises';
import path from 'path';
import crypto from 'crypto';
import { cloudinary, isCloudinaryConfigured } from '../config/cloudinary.js';

const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');

const ensureUploadsDir = async () => {
  await fs.mkdir(UPLOADS_DIR, { recursive: true });
};

export const uploadFileBuffer = async (file, folder = 'teamspace') => {
  const ext = path.extname(file.originalname || '') || '';
  const uniqueName = `${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;

  if (isCloudinaryConfigured) {
    const resourceType = file.mimetype.startsWith('image/') ? 'image' : 'raw';
    const result = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder,
          resource_type: resourceType,
          public_id: uniqueName.replace(ext, ''),
        },
        (error, uploaded) => {
          if (error) reject(error);
          else resolve(uploaded);
        }
      );
      stream.end(file.buffer);
    });

    return {
      filename: uniqueName,
      url: result.secure_url,
      publicId: result.public_id,
      storageProvider: 'cloudinary',
    };
  }

  await ensureUploadsDir();
  const filePath = path.join(UPLOADS_DIR, uniqueName);
  await fs.writeFile(filePath, file.buffer);

  return {
    filename: uniqueName,
    url: `/uploads/${uniqueName}`,
    publicId: '',
    storageProvider: 'local',
  };
};

export const deleteStoredFile = async ({ storageProvider, publicId, filename, mimeType }) => {
  if (storageProvider === 'cloudinary' && publicId && isCloudinaryConfigured) {
    const resourceType = mimeType?.startsWith('image/') ? 'image' : 'raw';
    await cloudinary.uploader.destroy(publicId, { resource_type: resourceType }).catch(() => null);
    return;
  }

  if (filename) {
    const safeName = path.basename(filename);
    await fs.unlink(path.join(UPLOADS_DIR, safeName)).catch(() => null);
  }
};
