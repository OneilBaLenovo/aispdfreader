import { useRef, useState } from 'react';
import { CircularPhotoCropper } from './CircularPhotoCropper';
import { AvatarImg, DocuraLogo, Icon } from './DocBadges';

const SUPPORTED_BADGES = [
  { label: 'PDF', bg: 'bg-doc-pdf-bg text-doc-pdf-fg' },
  { label: 'DOCX', bg: 'bg-doc-word-bg text-doc-word-fg' },
  { label: 'XLSX', bg: 'bg-doc-excel-bg text-doc-excel-fg' },
  { label: 'PPTX', bg: 'bg-doc-ppt-bg text-doc-ppt-fg' },
  { label: 'EPUB', bg: 'bg-doc-epub-bg text-doc-epub-fg' },
  { label: 'ZIP', bg: 'bg-light-surface-container text-light-on-surface-variant' },
  { label: 'Media', bg: 'bg-doc-media-bg text-doc-media-fg' },
];

export function WelcomeScreen({
  initialName = '',
  initialAvatarUrl,
  onComplete,
}: {
  initialName?: string;
  initialAvatarUrl?: string;
  onComplete: (profile: { userName: string; userAvatarUrl?: string }) => void;
}) {
  const [name, setName] = useState(initialName);
  const [avatarUrl, setAvatarUrl] = useState<string | undefined>(initialAvatarUrl);
  const [cropSource, setCropSource] = useState<string | null>(null);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const closeCropper = () => {
    setCropSource((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return null;
    });
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Please select a valid image file (PNG, JPG, WebP).');
      e.target.value = '';
      return;
    }
    setError('');
    setCropSource((prev) => {
      if (prev && prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return URL.createObjectURL(file);
    });
    e.target.value = '';
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = name.trim();
    if (!cleaned) {
      setError('Please enter your name to personalize your workspace.');
      return;
    }
    onComplete({
      userName: cleaned,
      userAvatarUrl: avatarUrl,
    });
  };

  return (
    <div className="min-h-screen w-full bg-light-background relative overflow-hidden flex items-center justify-center p-5 sm:p-8">
      {/* Subtle architectural background accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden"
      >
        <div className="absolute -top-32 -right-32 w-[480px] h-[480px] rounded-full bg-light-primary-container/55 blur-3xl" />
        <div className="absolute -bottom-32 -left-32 w-[440px] h-[440px] rounded-full bg-doc-epub-bg/70 blur-3xl" />
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handleFileChange}
      />

      <div className="relative z-10 w-full max-w-[460px] bg-light-surface/95 backdrop-blur-sm rounded-[28px] border border-light-outline-variant shadow-[0_24px_60px_rgba(23,25,31,0.09)] p-7 sm:p-9 flex flex-col gap-7 animate-sheet-in">
        {/* Brand & Welcome Heading */}
        <div className="flex flex-col items-center text-center gap-3">
          <DocuraLogo />
          <div className="flex flex-col gap-1.5 mt-1">
            <h1 className="font-headline text-[28px] sm:text-[32px] leading-tight tracking-tight text-light-on-surface">
              Welcome to DOCURA
            </h1>
            <p className="font-body text-body-md text-light-on-surface-variant max-w-sm">
              Your private, offline-first reader and studio for every document format.
            </p>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="flex flex-col gap-6">
          {/* Circular Profile Photo Selector */}
          <div className="flex flex-col items-center gap-2.5">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label={avatarUrl ? 'Change profile photo' : 'Upload profile photo'}
              className="group relative rounded-full focus:outline-none focus-visible:ring-4 focus-visible:ring-light-primary/30 transition-transform active:scale-[0.97]"
            >
              {avatarUrl ? (
                <AvatarImg
                  name={name || 'You'}
                  src={avatarUrl}
                  sizeClass="w-28 h-28"
                  textClass="text-3xl"
                />
              ) : name.trim() ? (
                <AvatarImg
                  name={name}
                  sizeClass="w-28 h-28"
                  textClass="text-3xl"
                />
              ) : (
                <span className="w-28 h-28 rounded-full bg-light-surface-container-low border-2 border-dashed border-light-outline-variant group-hover:border-light-primary flex flex-col items-center justify-center gap-1 text-light-on-surface-variant group-hover:text-light-primary transition-colors">
                  <Icon name="add_a_photo" size={28} />
                  <span className="font-label text-[11px] font-medium">Add photo</span>
                </span>
              )}

              <span className="absolute bottom-0.5 right-0.5 w-9 h-9 rounded-full bg-light-primary text-light-on-primary border-[3px] border-light-surface flex items-center justify-center shadow-md group-hover:scale-105 transition-transform">
                <Icon name={avatarUrl ? 'edit' : 'photo_camera'} size={16} />
              </span>
            </button>

            <div className="flex items-center gap-3 text-body-sm">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="font-label text-label-md text-light-primary hover:underline"
              >
                {avatarUrl ? 'Adjust / Change photo' : 'Choose profile photo'}
              </button>
              {avatarUrl && (
                <>
                  <span className="text-light-outline">·</span>
                  <button
                    type="button"
                    onClick={() => setAvatarUrl(undefined)}
                    className="font-label text-label-md text-light-on-surface-variant hover:text-light-error"
                  >
                    Remove
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Name Field */}
          <label className="flex flex-col gap-1.5">
            <span className="font-title text-title-sm text-light-on-surface">
              Your name
            </span>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error) setError('');
              }}
              placeholder="Enter your full name"
              autoFocus
              maxLength={60}
              className="w-full h-12 px-4 rounded-xl bg-light-surface-container-low border border-light-outline-variant font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant/75 focus:outline-none focus:border-light-primary focus:ring-2 focus:ring-light-primary/20 transition-all"
            />
            {error && (
              <span className="font-body text-body-sm text-light-error mt-0.5">
                {error}
              </span>
            )}
          </label>

          {/* Primary Submit CTA */}
          <button
            type="submit"
            className="w-full h-12 rounded-full bg-light-primary text-light-on-primary font-label text-label-lg font-semibold inline-flex items-center justify-center gap-2 shadow-[0_6px_18px_rgba(61,71,133,0.28)] hover:opacity-95 active:scale-[0.99] transition-all"
          >
            <span>Get Started</span>
            <Icon name="arrow_forward" size={20} />
          </button>
        </form>

        {/* Supported Formats Footer */}
        <div className="pt-4 border-t border-light-outline-variant flex flex-col items-center gap-2.5">
          <div className="flex flex-wrap justify-center gap-1.5">
            {SUPPORTED_BADGES.map((b) => (
              <span
                key={b.label}
                className={`px-2 py-0.5 rounded-sm font-mono text-[10px] font-medium ${b.bg}`}
              >
                {b.label}
              </span>
            ))}
          </div>
          <span className="font-body text-[12px] text-light-on-surface-variant">
            100% private · Stored locally on your device
          </span>
        </div>
      </div>

      {/* Telegram-style circular photo cropper */}
      {cropSource && (
        <CircularPhotoCropper
          imageSrc={cropSource}
          onCancel={closeCropper}
          onApply={(croppedDataUrl) => {
            setAvatarUrl(croppedDataUrl);
            closeCropper();
          }}
        />
      )}
    </div>
  );
}
