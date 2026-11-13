import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { STATUS_NAMES, type Status } from '@plem/shared';
import { useOpenForms } from './OpenForms';

/** Управляемая форма: заголовок, командная панель, тело */
export function Form({ title, commands, children }: { title: string; commands?: ReactNode; children: ReactNode }) {
  const nav = useNavigate();
  const { closeCurrent } = useOpenForms(title);
  return (
    <div className="mf">
      <div className="mf-title">
        <div className="nav"><button title="Закрыть форму" onClick={() => closeCurrent(nav)}>‹</button></div>
        <h2>{title}</h2>
      </div>
      {commands && <div className="cbar">{commands}</div>}
      {children}
    </div>
  );
}

export function Field({ label, sql, children }: { label: string; sql?: string; children: ReactNode }) {
  return <div className="f"><label>{label}{sql && <span className="sqlf">{sql}</span>}</label>{children}</div>;
}

export const ErrorMsg = ({ error }: { error?: string | null }) => (error ? <div className="msg err" role="alert">{error}</div> : null);

const ST_COLORS: Record<string, string> = {
  СЭ: 'var(--st-se)', Э: 'var(--st-e)', ПП: 'var(--st-pp)', П: 'var(--st-p)', М: 'var(--st-m)', 'На племя': 'var(--st-pp)',
  'Класс 1': 'var(--st-se)', 'Класс 2': 'var(--st-e)', 'Класс 3': 'var(--st-pp)', 'Класс 4': 'var(--st-p)', 'Класс 5': 'var(--st-m)',
};
export const outcomeColor = (c: string) => ST_COLORS[c] || '#c8c8c8';
export function Badge({ code }: { code?: string | null }) {
  if (!code) return <span className="st none">—</span>;
  return <span className="st" style={{ background: outcomeColor(code) }} title={STATUS_NAMES[code as Status] || ''}>{code}</span>;
}

/** Ввод номера зверя со сканированием QR: камера через BarcodeDetector (Chrome, Android) или USB-сканер/клавиатура */
export function ScanDialog({ onResult, onClose }: { onResult: (id: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [manual, setManual] = useState('');
  const [note, setNote] = useState('Наведите камеру на QR-код трафаретки');
  useEffect(() => {
    const BD = (window as unknown as { BarcodeDetector?: new (o: object) => { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> } }).BarcodeDetector;
    if (!BD || !navigator.mediaDevices) { setNote('Камера в этом браузере недоступна — введите номер или используйте сканер штрихкодов'); return; }
    let stream: MediaStream | null = null; let stop = false;
    const det = new BD({ formats: ['qr_code'] });
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(async (s) => {
      stream = s;
      if (!video.current) return;
      video.current.srcObject = s; await video.current.play();
      const loop = async () => {
        if (stop || !video.current) return;
        const codes = await det.detect(video.current).catch(() => []);
        const id = codes.length ? parseQr(codes[0].rawValue) : '';
        if (id) { onResult(id); return; }
        requestAnimationFrame(loop);
      };
      loop();
    }).catch(() => setNote('Нет доступа к камере — введите номер вручную'));
    return () => { stop = true; stream?.getTracks().forEach((t) => t.stop()); };
  }, [onResult]);
  return (
    <div className="ov" onClick={onClose}>
      <div className="dlg" onClick={(e) => e.stopPropagation()}>
        <div className="dh">Сканирование QR<button className="ib" onClick={onClose}>✕</button></div>
        <div className="db">
          <video ref={video} muted playsInline />
          <p className="hint">{note}</p>
          <div className="inl">
            <input className="i" autoFocus value={manual} placeholder="ID или содержимое QR" onChange={(e) => setManual(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && manual) onResult(parseQr(manual)); }} />
            <button className="b def" disabled={!manual} onClick={() => onResult(parseQr(manual))}>OK</button>
          </div>
        </div>
      </div>
    </div>
  );
}
/** QR трафаретки (формируется в Excel): «ID: 1150045\nВид: Соболь\nБригада: 1» или просто номер */
export function parseQr(raw: string) {
  const m = raw.match(/ID\s*[:=]\s*(\d+)/i);
  return (m ? m[1] : raw).trim();
}

export function Kpi({ value, label }: { value: ReactNode; label: string }) {
  return <div className="kpi"><b>{value}</b><span>{label}</span></div>;
}

export const num = (v: string) => (v.trim() === '' ? null : Number(v.replace(',', '.')));
