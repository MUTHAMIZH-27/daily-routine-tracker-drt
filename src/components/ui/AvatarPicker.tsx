import React, { useEffect, useRef, useState } from 'react';
import { Camera, FolderOpen, Trash2, User } from 'lucide-react';
import { Button } from './Button';

interface AvatarPickerProps {
  currentUrl: string | null;
  pendingFile: Blob | File | null;
  markedRemoved: boolean;
  onSelectFile: (file: Blob | File) => void;
  onRemove: () => void;
}

export function AvatarPicker({
  currentUrl,
  pendingFile,
  markedRemoved,
  onSelectFile,
  onRemove
}: AvatarPickerProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [cameraActive, setCameraActive] = useState(false);
  const [capturedBlob, setCapturedBlob] = useState<Blob | null>(null);
  const [capturedPreview, setCapturedPreview] = useState<string | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);

  useEffect(() => {
    if (!pendingFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(pendingFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [pendingFile]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
      if (capturedPreview) {
        URL.revokeObjectURL(capturedPreview);
      }
    };
  }, [capturedPreview]);

  function stopCamera() {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }

  async function startCamera() {
    setCameraError(null);
    setCapturedBlob(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'Camera capture is not supported in this browser or context. Please use Choose from File Manager.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user' },
        audio: false
      });
      streamRef.current = stream;
      setCameraActive(true);
      window.requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => {});
        }
      });
    } catch (err) {
      const msg = (err as Error).message || '';
      if (msg.toLowerCase().includes('denied') || msg.toLowerCase().includes('permission')) {
        setCameraError('Camera permission was denied. Allow camera access or choose an image file.');
      } else {
        setCameraError('Could not open camera on this device. Choose an image file instead.');
      }
    }
  }

  function capturePhoto() {
    const video = videoRef.current;
    if (!video) return;
    const width = video.videoWidth || 480;
    const height = video.videoHeight || 480;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, width, height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        stopCamera();
        setCapturedBlob(blob);
        setCapturedPreview(URL.createObjectURL(blob));
      },
      'image/jpeg',
      0.9
    );
  }

  function confirmCapturedPhoto() {
    if (capturedBlob) {
      onSelectFile(capturedBlob);
    }
    setCapturedBlob(null);
    if (capturedPreview) {
      URL.revokeObjectURL(capturedPreview);
      setCapturedPreview(null);
    }
  }

  function cancelCapturedPhoto() {
    setCapturedBlob(null);
    if (capturedPreview) {
      URL.revokeObjectURL(capturedPreview);
      setCapturedPreview(null);
    }
    stopCamera();
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    setCameraError(null);
    const file = e.target.files?.[0];
    // Reset input value so selecting the same filename again still triggers onChange
    e.target.value = '';
    if (!file) return;
    const allowedMimeTypes = new Set([
      'image/jpeg',
      'image/png',
      'image/webp',
      'image/gif'
    ]);
    if (!allowedMimeTypes.has(file.type)) {
      setCameraError('Please select a valid image file (PNG, JPG, WebP, or GIF).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setCameraError('Profile image must be 5 MB or smaller.');
      return;
    }
    onSelectFile(file);
  }

  const shownUrl = markedRemoved ? null : previewUrl || currentUrl;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-4">
        <div className="h-20 w-20 shrink-0 overflow-hidden rounded-full border border-border bg-surface-2 flex items-center justify-center">
          {shownUrl ? (
            <img
              src={shownUrl}
              alt="Profile picture preview"
              className="h-full w-full object-cover"
            />
          ) : (
            <User className="h-8 w-8 text-muted" aria-hidden="true" />
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif"
            onChange={handleFileChange}
            className="hidden"
            aria-label="Choose profile picture from file manager"
          />
          <Button
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
          >
            <FolderOpen className="h-4 w-4" aria-hidden="true" />
            Choose from File Manager
          </Button>
          <Button variant="outline" size="sm" onClick={startCamera}>
            <Camera className="h-4 w-4" aria-hidden="true" />
            Camera
          </Button>
          {(shownUrl || currentUrl) && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                cancelCapturedPhoto();
                onRemove();
              }}
            >
              <Trash2 className="h-4 w-4 text-danger" aria-hidden="true" />
              Remove Picture
            </Button>
          )}
        </div>
      </div>

      {cameraError && (
        <p role="alert" className="text-xs text-danger">
          {cameraError}
        </p>
      )}

      {cameraActive && (
        <div className="rounded-xl border border-border bg-bg p-3 space-y-3">
          <video
            ref={videoRef}
            playsInline
            muted
            className="w-full max-h-60 rounded-lg bg-black object-cover"
          />
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" size="sm" onClick={stopCamera}>
              Cancel
            </Button>
            <Button size="sm" onClick={capturePhoto}>
              Take Photo
            </Button>
          </div>
        </div>
      )}

      {capturedPreview && (
        <div className="rounded-xl border border-border bg-bg p-3 space-y-3">
          <img
            src={capturedPreview}
            alt="Captured photo preview"
            className="mx-auto max-h-56 rounded-lg object-cover"
          />
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="outline" size="sm" onClick={cancelCapturedPhoto}>
              Cancel
            </Button>
            <Button size="sm" onClick={confirmCapturedPhoto}>
              Confirm Photo
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
