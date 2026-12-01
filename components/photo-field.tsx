"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Banner, Button } from "@/components/ui";

const ACCEPTED_IMAGES = "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp";
const MAX_CAPTURE_DIMENSION = 1920;

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

function captureFilename(prefix: string) {
  const now = new Date();
  const pad = (value: number) => String(value).padStart(2, "0");
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `${prefix}-${stamp}.jpg`;
}

function isTouchDevice() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(pointer: coarse)").matches ||
    /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)
  );
}

function cameraErrorMessage(error: unknown) {
  if (typeof window !== "undefined" && !window.isSecureContext) {
    return "Kamera langsung membutuhkan koneksi HTTPS atau localhost. Gunakan tombol di bawah untuk mengambil foto dari perangkat.";
  }
  const name = error instanceof DOMException || error instanceof Error ? error.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return "Izin kamera ditolak. Izinkan akses kamera di pengaturan browser lalu coba lagi.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "Kamera tidak ditemukan pada perangkat ini.";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "Kamera sedang digunakan oleh aplikasi lain. Tutup aplikasi tersebut lalu coba lagi.";
  }
  return "Gagal membuka kamera. Pastikan kamera tersedia dan izin browser telah diberikan.";
}

function CameraIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.6a1.5 1.5 0 0 0 1.25-.67l.65-.98A1.5 1.5 0 0 1 11.25 3.7h1.5a1.5 1.5 0 0 1 1.25.65l.65.98A1.5 1.5 0 0 0 15.9 6h1.6A2.5 2.5 0 0 1 20 8.5v8A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5v-8Z"
      />
      <circle cx="12" cy="12.5" r="3.5" />
    </svg>
  );
}

function UploadIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M12 16V5m0 0-4 4m4-4 4 4" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 16.5v1A2.5 2.5 0 0 0 6.5 20h11a2.5 2.5 0 0 0 2.5-2.5v-1" />
    </svg>
  );
}

function SwitchCameraIcon({ className = "h-4 w-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M20 7v5h-5M4 17v-5h5" />
      <path strokeLinecap="round" strokeLinejoin="round" d="M6.4 9A7 7 0 0 1 18.8 9.2L20 12M17.6 15a7 7 0 0 1-12.4-.2L4 12" />
    </svg>
  );
}

export function PhotoField({
  label,
  hint,
  required = false,
  filePrefix = "foto",
  value,
  error,
  before,
  after,
  onChange,
}: {
  label: string;
  hint?: string;
  required?: boolean;
  filePrefix?: string;
  value: File | null;
  error?: string;
  before?: React.ReactNode;
  after?: React.ReactNode;
  onChange: (file: File | null) => void;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!value) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(value);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [value]);

  function handleInputChange(event: React.ChangeEvent<HTMLInputElement>) {
    const picked = event.target.files?.[0] ?? null;
    event.target.value = "";
    if (picked) onChange(picked);
  }

  function handleOpenCamera() {
    if (typeof navigator !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia)) {
      setCameraOpen(true);
      return;
    }
    if (isTouchDevice()) {
      cameraInputRef.current?.click();
      return;
    }
    setCameraOpen(true);
  }

  function handleClear() {
    onChange(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
  }

  return (
    <div className="block text-sm">
      <span className="mb-1 block font-medium">
        {label}
        {required ? <span className="ml-0.5 text-[#c2410c]">*</span> : null}
      </span>

      {before ? <div className="mb-2">{before}</div> : null}

      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPTED_IMAGES}
        className="sr-only"
        tabIndex={-1}
        onChange={handleInputChange}
      />
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        className="sr-only"
        tabIndex={-1}
        onChange={handleInputChange}
      />

      {value ? (
        <div className="rounded-lg border border-[#e4d9c8] bg-white p-2.5">
          <div className="flex items-center gap-3">
            {previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewUrl}
                alt={label}
                className="h-14 w-14 shrink-0 rounded-md border border-[#efe6d8] bg-[#f6f1e8] object-cover"
              />
            ) : null}
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium text-[#1c1915]" title={value.name}>
                {value.name}
              </div>
              <div className="text-xs text-[#6f675d]">{formatBytes(value.size)}</div>
            </div>
          </div>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <Button type="button" variant="ghost" className="gap-1.5 px-2.5 py-1.5 text-xs" onClick={() => fileInputRef.current?.click()}>
              <UploadIcon className="h-3.5 w-3.5" />
              Ganti file
            </Button>
            <Button type="button" variant="ghost" className="gap-1.5 px-2.5 py-1.5 text-xs" onClick={handleOpenCamera}>
              <CameraIcon className="h-3.5 w-3.5" />
              Buka kamera
            </Button>
            <button
              type="button"
              className="ml-auto cursor-pointer px-1 text-xs font-medium text-[#9f221b] hover:underline"
              onClick={handleClear}
            >
              Hapus
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2 rounded-lg border border-[#e4d9c8] bg-white p-2">
          <Button type="button" variant="ghost" className="flex-1 gap-1.5 py-1.5" onClick={() => fileInputRef.current?.click()}>
            <UploadIcon />
            Pilih file
          </Button>
          <Button type="button" variant="ghost" className="flex-1 gap-1.5 py-1.5" onClick={handleOpenCamera}>
            <CameraIcon />
            Buka kamera
          </Button>
        </div>
      )}

      {error ? <span className="mt-1 block text-xs text-[#9f221b]">{error}</span> : null}
      {after ? <div className="mt-2">{after}</div> : null}
      {hint ? <span className="mt-1 block text-xs text-[#6f675d]">{hint}</span> : null}

      {cameraOpen ? (
        <CameraCaptureModal
          title={label}
          filePrefix={filePrefix}
          onClose={() => setCameraOpen(false)}
          onCapture={(file) => {
            onChange(file);
            setCameraOpen(false);
          }}
          onFallbackPicker={() => {
            setCameraOpen(false);
            cameraInputRef.current?.click();
          }}
        />
      ) : null}
    </div>
  );
}

function CameraCaptureModal({
  title,
  filePrefix,
  onClose,
  onCapture,
  onFallbackPicker,
}: {
  title: string;
  filePrefix: string;
  onClose: () => void;
  onCapture: (file: File) => void;
  onFallbackPicker: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const requestSeqRef = useRef(0);

  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [starting, setStarting] = useState(true);
  const [ready, setReady] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [canSwitchCamera, setCanSwitchCamera] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [capturedFile, setCapturedFile] = useState<File | null>(null);
  const [capturedUrl, setCapturedUrl] = useState<string | null>(null);

  const stopStream = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const handleClose = useCallback(() => {
    requestSeqRef.current += 1;
    stopStream();
    onClose();
  }, [onClose, stopStream]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        handleClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [handleClose]);

  useEffect(() => {
    if (!capturedFile) {
      setCapturedUrl(null);
      return;
    }
    const url = URL.createObjectURL(capturedFile);
    setCapturedUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [capturedFile]);

  const startCamera = useCallback(
    async (mode: "environment" | "user") => {
      const seq = ++requestSeqRef.current;
      stopStream();
      setReady(false);
      setStarting(true);
      setCameraError(null);

      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setStarting(false);
        setCameraError(cameraErrorMessage(null));
        return;
      }

      const attempts: MediaStreamConstraints[] = [
        { video: { facingMode: { ideal: mode }, width: { ideal: 1600 }, height: { ideal: 1200 } }, audio: false },
        { video: { facingMode: mode }, audio: false },
        { video: true, audio: false },
      ];

      let stream: MediaStream | null = null;
      let lastError: unknown = null;

      for (const constraints of attempts) {
        try {
          stream = await navigator.mediaDevices.getUserMedia(constraints);
          break;
        } catch (err) {
          lastError = err;
          const name = err instanceof DOMException || err instanceof Error ? err.name : "";
          if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "NotFoundError") {
            break;
          }
        }
      }

      if (seq !== requestSeqRef.current) {
        if (stream) {
          for (const track of stream.getTracks()) track.stop();
        }
        return;
      }

      if (!stream) {
        setStarting(false);
        setCameraError(cameraErrorMessage(lastError));
        return;
      }

      streamRef.current = stream;

      if (navigator.mediaDevices.enumerateDevices) {
        navigator.mediaDevices
          .enumerateDevices()
          .then((devices) => {
            if (seq !== requestSeqRef.current) return;
            const cameras = devices.filter((device) => device.kind === "videoinput");
            setCanSwitchCamera(cameras.length > 1 || isTouchDevice());
          })
          .catch(() => {
            if (seq === requestSeqRef.current) setCanSwitchCamera(isTouchDevice());
          });
      } else {
        setCanSwitchCamera(isTouchDevice());
      }

      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        try {
          await video.play();
        } catch {
          // Ignore AbortError when dialog closes quickly
        }
      }
      if (seq === requestSeqRef.current) {
        setStarting(false);
      }
    },
    [stopStream],
  );

  useEffect(() => {
    if (capturedFile) return;
    void startCamera(facingMode);
    return () => {
      requestSeqRef.current += 1;
      stopStream();
    };
  }, [capturedFile, facingMode, startCamera, stopStream]);

  function handleTakePhoto() {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0 || capturing) return;
    setCapturing(true);
    const scale = Math.min(1, MAX_CAPTURE_DIMENSION / Math.max(video.videoWidth, video.videoHeight));
    const width = Math.max(1, Math.round(video.videoWidth * scale));
    const height = Math.max(1, Math.round(video.videoHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setCapturing(false);
      setCameraError("Gagal memproses gambar dari kamera.");
      return;
    }
    ctx.drawImage(video, 0, 0, width, height);
    canvas.toBlob(
      (blob) => {
        setCapturing(false);
        if (!blob) {
          setCameraError("Gagal menyimpan tangkapan kamera.");
          return;
        }
        const file = new File([blob], captureFilename(filePrefix), {
          type: "image/jpeg",
          lastModified: Date.now(),
        });
        stopStream();
        setCapturedFile(file);
      },
      "image/jpeg",
      0.9,
    );
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center overflow-y-auto bg-[#14171c]/70 p-4"
      onMouseDown={(event) => {
        event.stopPropagation();
        handleClose();
      }}
    >
      <div
        className="w-full max-w-xl rounded-xl border border-[#e4d9c8] bg-[#fffdf8] shadow-2xl"
        role="dialog"
        aria-modal="true"
        aria-label={`Kamera - ${title}`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#e4d9c8] px-5 py-3.5">
          <h3 className="text-base font-semibold">Kamera · {title}</h3>
          <button type="button" onClick={handleClose} className="cursor-pointer text-sm text-[#6f675d]">
            Tutup
          </button>
        </div>

        <div className="space-y-4 p-5">
          {cameraError ? <Banner tone="error">{cameraError}</Banner> : null}

          {capturedUrl && capturedFile ? (
            <div className="overflow-hidden rounded-lg border border-[#e4d9c8] bg-[#14171c]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={capturedUrl} alt="Hasil foto kamera" className="max-h-[60vh] w-full object-contain" />
            </div>
          ) : (
            <div className="relative overflow-hidden rounded-lg border border-[#e4d9c8] bg-[#14171c]">
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                onLoadedMetadata={() => setReady(true)}
                onCanPlay={() => setReady(true)}
                className={`max-h-[60vh] min-h-[260px] w-full object-contain ${facingMode === "user" ? "-scale-x-100" : ""}`}
              />
              {starting && !cameraError ? (
                <div className="absolute inset-0 flex items-center justify-center bg-[#14171c]/70 text-sm text-[#fffdf8]">
                  Membuka kamera...
                </div>
              ) : null}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            {capturedFile ? (
              <>
                <Button type="button" variant="ghost" onClick={() => setCapturedFile(null)}>
                  Ambil ulang
                </Button>
                <div className="flex gap-2">
                  <Button type="button" variant="ghost" onClick={handleClose}>
                    Batal
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      onCapture(capturedFile);
                    }}
                  >
                    Pakai foto
                  </Button>
                </div>
              </>
            ) : cameraError ? (
              <>
                <Button type="button" variant="ghost" onClick={onFallbackPicker}>
                  Kamera perangkat / File
                </Button>
                <div className="flex gap-2">
                  <Button type="button" variant="ghost" onClick={handleClose}>
                    Batal
                  </Button>
                  <Button type="button" onClick={() => void startCamera(facingMode)}>
                    Coba lagi
                  </Button>
                </div>
              </>
            ) : (
              <>
                <div>
                  {canSwitchCamera ? (
                    <Button
                      type="button"
                      variant="ghost"
                      className="gap-1.5"
                      disabled={starting}
                      onClick={() => setFacingMode((current) => (current === "environment" ? "user" : "environment"))}
                    >
                      <SwitchCameraIcon />
                      Ganti kamera
                    </Button>
                  ) : null}
                </div>
                <div className="flex gap-2">
                  <Button type="button" variant="ghost" onClick={handleClose}>
                    Batal
                  </Button>
                  <Button
                    type="button"
                    className="gap-1.5"
                    disabled={!ready || starting || capturing}
                    onClick={handleTakePhoto}
                  >
                    <CameraIcon />
                    {capturing ? "Memproses..." : "Ambil foto"}
                  </Button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
