import type { ReceiptImage } from '../lib/capture';

export interface WebCameraCaptureProps {
  onCapture: (asset: ReceiptImage) => void;
  onPickGallery: () => void;
  onCancel: () => void;
}

export default function WebCameraCapture(_props: WebCameraCaptureProps) {
  return null;
}
