export const MAX_PROFILE_PHOTO_FILE_SIZE = 5 * 1024 * 1024;
export const MAX_PROFILE_PHOTO_DATA_LENGTH = 150_000;

const MAX_IMAGE_DIMENSION = 256;
const MAX_IMAGE_PIXELS = 25_000_000;
const JPEG_QUALITY = 0.78;

export async function processProfilePhoto(file) {
  if (!file || typeof file.type !== 'string' || !file.type.startsWith('image/')) {
    throw new TypeError('Choose a valid image file.');
  }
  if (file.size === 0) {
    throw new TypeError('The selected image is empty. Choose another image.');
  }
  if (file.size > MAX_PROFILE_PHOTO_FILE_SIZE) {
    throw new TypeError('Choose an image that is 5 MB or smaller.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = () => reject(new TypeError('This file could not be read as an image. Choose another image.'));
      image.src = objectUrl;
    });

    const sourceWidth = image.naturalWidth;
    const sourceHeight = image.naturalHeight;
    if (!sourceWidth || !sourceHeight) {
      throw new TypeError('This image has invalid dimensions. Choose another image.');
    }
    if (sourceWidth * sourceHeight > MAX_IMAGE_PIXELS) {
      throw new TypeError('Image dimensions are too large to process. Choose a smaller image.');
    }

    const scale = Math.min(1, MAX_IMAGE_DIMENSION / Math.max(sourceWidth, sourceHeight));
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const context = canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('This browser cannot process profile pictures.');
    }

    context.fillStyle = '#fff';
    context.fillRect(0, 0, width, height);

    let photoData;
    try {
      context.drawImage(image, 0, 0, width, height);
      photoData = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
    } catch (error) {
      throw new TypeError('This image could not be compressed. Choose another image.', { cause: error });
    }
    if (!photoData.startsWith('data:image/jpeg;base64,')) {
      throw new Error('This browser could not create a JPEG preview. Try another browser.');
    }
    if (photoData.length > MAX_PROFILE_PHOTO_DATA_LENGTH) {
      throw new TypeError('The compressed image is still too large. Choose a smaller image.');
    }

    return photoData;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
