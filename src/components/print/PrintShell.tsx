import type { ReactNode } from 'react';
import { Printer } from 'lucide-react';
import { LOGO_URL } from '../../lib/assets';

/** Letterhead used on every printout: logo, line, tagline and company name. */
export function Letterhead() {
  return (
    <header className="lh">
      <span className="lh-line short" />
      <img src={LOGO_URL} alt="Bridges of Hope Bulacan" />
      <div className="lh-right">
        <em>Your journey starts here</em>
        <span className="lh-line" />
        <b>LEONARTE&apos; WELLNESS CORPORATION</b>
      </div>
    </header>
  );
}

export function PrintFooter() {
  return (
    <footer className="pr-foot">
      <p>0917 144 7094 / 0917 311 3920 / (044) 641 2612 · bridgesofhopebulacan@gmail.com</p>
      <p>#324 Purok 3, Barangay Piel, Baliuag Bulacan 3006 · www.bridgesofhope.com.ph</p>
      <p>Confidential. Protected under the Data Privacy Act of 2012 (RA 10173).</p>
    </footer>
  );
}

/** Page frame for printouts: a print button on screen, letterhead and footer on paper. */
export default function PrintShell({ title, landscape, children }: { title: string; landscape?: boolean; children: ReactNode }) {
  return (
    <div className={landscape ? 'print-page wide' : 'print-page'}>
      <style>{`@page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: 10mm; }`}</style>
      <div className="print-toolbar">
        <button className="btn primary" onClick={() => window.print()}>
          <Printer size={16} aria-hidden /> Print or save as PDF
        </button>
        <span className="muted small-text">Tip: in the print window, switch off &quot;Headers and footers&quot;.</span>
      </div>
      <Letterhead />
      <h1 className="pr-title">{title}</h1>
      {children}
      <PrintFooter />
    </div>
  );
}

export function PrintRow({ label, value }: { label: string; value?: string }) {
  return (
    <div className="pr-row">
      <span>{label}:</span>
      <b>{value ?? ''}</b>
    </div>
  );
}
