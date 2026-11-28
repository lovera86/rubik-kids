import { Icon } from './icons';
import { useState } from 'react';
import { COLORS, COLOR_ES, COLOR_SYMBOL, ColorName, ColorState, DISPLAY_HEX, inkDark } from '../core/colors';
import { FACES, Face } from '../core/geometry';

export function Sticker({ c, onClick, pulse, size = 'md', label, doubt }: { c: ColorName | null; onClick?: () => void; pulse?: boolean; size?: 'sm' | 'md' | 'lg'; label?: string; doubt?: boolean }) {
  const style = { background: c ? DISPLAY_HEX[c] : '#d9dce3' };
  const content = doubt ? '?' : c ? COLOR_SYMBOL[c] : '?';
  const cls = `sticker ${size} ${pulse ? 'pulse' : ''} ${doubt ? 'doubt' : ''} ${inkDark(c) ? 'dark-ink' : ''}`;
  return onClick
    ? <button className={cls} style={style} onClick={onClick} aria-label={label ?? (c ? COLOR_ES[c] : 'sin color')}>{content}</button>
    : <span className={cls} style={style} aria-label={label ?? (c ? COLOR_ES[c] : 'sin color')}>{content}</span>;
}

/** Cuadrícula 3×3 de una cara. */
export function FaceGrid({ colors, onTap, pulse, size = 'lg', doubt }: { colors: (ColorName | null)[]; onTap?: (i: number) => void; pulse?: number[]; size?: 'sm' | 'md' | 'lg'; doubt?: boolean[] }) {
  return (
    <div className={`face-grid ${size}`}>
      {colors.map((c, i) => <Sticker key={i} c={c} size={size} pulse={pulse?.includes(i)} onClick={onTap ? () => onTap(i) : undefined} doubt={doubt?.[i]} label={`Casilla ${i + 1}: ${c ? COLOR_ES[c] : 'sin color'}${doubt?.[i] ? ' (dudosa)' : ''}`} />)}
    </div>
  );
}

export function Palette({ value, onPick }: { value: ColorName | null; onPick: (c: ColorName) => void }) {
  return (
    <div className="palette" role="radiogroup" aria-label="Colores">
      {COLORS.map((c) => (
        <button key={c} role="radio" aria-checked={value === c} className={`swatch ${value === c ? 'on' : ''} ${inkDark(c) ? 'dark-ink' : ''}`}
          style={{ background: DISPLAY_HEX[c] }} onClick={() => onPick(c)}>
          <span>{COLOR_SYMBOL[c]}</span><small>{COLOR_ES[c]}</small>
        </button>
      ))}
    </div>
  );
}

/** Desarrollo plano del cubo (cruz) para revisar y corregir cualquier casilla. */
export function Net({ colors, onTap, pulse }: { colors: ColorState; onTap?: (i: number) => void; pulse?: number[] }) {
  const pos: Record<Face, [number, number]> = { U: [1, 0], L: [0, 1], F: [1, 1], R: [2, 1], B: [3, 1], D: [1, 2] };
  return (
    <div className="net">
      {FACES.map((f, fi) => (
        <div key={f} className="net-face" style={{ gridColumn: pos[f][0] + 1, gridRow: pos[f][1] + 1 }}>
          {Array.from({ length: 9 }, (_, k) => {
            const i = fi * 9 + k;
            return <Sticker key={i} c={colors[i]} size="sm" pulse={pulse?.includes(i)} onClick={onTap ? () => onTap(i) : undefined} />;
          })}
        </div>
      ))}
    </div>
  );
}

/** Selector emergente para corregir una casilla. */
export function ColorPicker({ current, onPick, onClose }: { current: ColorName | null; onPick: (c: ColorName) => void; onClose: () => void }) {
  const [v] = useState(current);
  return (
    <div className="modal" role="dialog" aria-label="Elige el color correcto" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <h3>¿De qué color es esta casilla?</h3>
        <Palette value={v} onPick={(c) => { onPick(c); onClose(); }} />
        <button className="btn" onClick={onClose}>Cerrar</button>
      </div>
    </div>
  );
}

export function SpeakButton({ onClick }: { onClick: () => void }) {
  return <button className="icon-btn" onClick={onClick} aria-label="Escuchar otra vez"><Icon name="sound" /></button>;
}
