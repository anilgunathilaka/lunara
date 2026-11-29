'use client';

import { useRef, useState } from 'react';

interface JacketPhotoFieldProps {
  label: string;
  hint: string;
  /** Largest photo accepted, in bytes (MAX_PHOTO_BYTES). */
  maxBytes: number;
  messages: {
    tooBig: string; // the photo is over the size limit
    unreadable: string; // the browser can't open it (HEIC, a broken file …)
    working: string; // the colour is still being worked out
  };
}

/**
 * The jacket's photograph, chosen in the add-jacket form (founder decision
 * 2026-11-14: jackets are shown by their photograph, not a colour). The
 * file is sent with the form, stored byte-for-byte (docs/4-architecture.md
 * §4). Its average colour is worked out here, in the browser, and sent as
 * the jacket's stand-in colour: the block shown while the photograph loads,
 * and the tint the 3D preview uses.
 *
 * A photo that is too big or can't be opened is caught here, beside the
 * field, before the form is sent (founder decision 2026-11-29), and the form
 * can't be sent until the colour is worked out.
 */
export function JacketPhotoField({ label, hint, maxBytes, messages }: JacketPhotoFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [colour, setColour] = useState('');
  const [problem, setProblem] = useState<string | null>(null);

  function fail(message: string) {
    setProblem(message);
    setColour('');
    setPreview(null);
    inputRef.current?.setCustomValidity(message);
  }

  function choose(file: File | undefined) {
    if (preview) URL.revokeObjectURL(preview);
    setProblem(null);
    setColour('');
    inputRef.current?.setCustomValidity('');
    if (!file) {
      setPreview(null);
      return;
    }
    if (file.size > maxBytes) return fail(messages.tooBig);
    // Until the colour is known, the browser holds the form back.
    inputRef.current?.setCustomValidity(messages.working);
    const url = URL.createObjectURL(file);
    setPreview(url);
    const image = new Image();
    image.onerror = () => {
      URL.revokeObjectURL(url);
      fail(messages.unreadable);
    };
    image.onload = () => {
      // Shrink to a few pixels and average them: enough for a stand-in colour.
      const size = 16;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const context = canvas.getContext('2d');
      if (!context) return fail(messages.unreadable);
      context.drawImage(image, 0, 0, size, size);
      const data = context.getImageData(0, 0, size, size).data;
      let r = 0;
      let g = 0;
      let b = 0;
      for (let i = 0; i < data.length; i += 4) {
        r += data[i]!;
        g += data[i + 1]!;
        b += data[i + 2]!;
      }
      const n = data.length / 4;
      const part = (v: number) => Math.round(v / n).toString(16).padStart(2, '0');
      setColour(`#${part(r)}${part(g)}${part(b)}`);
      inputRef.current?.setCustomValidity('');
    };
    image.src = url;
  }

  return (
    <div className="flex flex-col gap-1">
      <label className="field-label" htmlFor="swatch">
        {label}
      </label>
      <input
        ref={inputRef}
        id="swatch"
        name="swatch"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="input"
        required
        aria-invalid={problem ? true : undefined}
        aria-describedby={problem ? 'swatch-problem swatch-hint' : 'swatch-hint'}
        onChange={(event) => choose(event.target.files?.[0])}
      />
      <input type="hidden" name="colourHex" value={colour} />
      {problem && (
        <p id="swatch-problem" className="field-message field-message-error" role="alert">
          {problem}
        </p>
      )}
      <p id="swatch-hint" className="field-message">
        {hint}
      </p>
      {preview && (
        // A local object URL: next/image cannot load it, a plain img can.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={preview} alt="" className="ops-jacket-preview" />
      )}
    </div>
  );
}
