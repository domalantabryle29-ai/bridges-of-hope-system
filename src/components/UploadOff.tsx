import { CloudOff } from 'lucide-react';
import { STORAGE_NOTICE } from '../lib/storage';

/** Shown after someone presses an upload button while file storage is not turned on. */
export default function UploadOff({ children }: { children: string }) {
  return (
    <div className="notice warn upload-off" role="alert">
      <CloudOff size={16} aria-hidden />
      <span>
        {STORAGE_NOTICE} {children}
      </span>
    </div>
  );
}
