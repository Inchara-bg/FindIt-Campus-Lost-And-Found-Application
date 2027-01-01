import { deleteObject, ref } from 'firebase/storage';
import { storage } from '../firebase';

export interface UploadResult {
  imageUrl: string;
  imagePath: string;
}

export function isImageUploadEnabled(): boolean {
  return false;
}

export async function deleteItemImage(imagePath?: string): Promise<void> {
  if (!imagePath || imagePath.startsWith('cloudinary:')) return;
  try {
    await deleteObject(ref(storage, imagePath));
  } catch (error) {
    console.warn('Could not delete item image from Storage:', error);
  }
}
