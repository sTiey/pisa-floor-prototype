import { ChevronDown, FileSpreadsheet, Library, PencilLine, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { T } from '../text';
import { hashOf } from './nav';

const W = T.admin.products.ways;

/**
 * One way in to adding products, three ways to do it (in place of three buttons and two menu entries): the Library
 * first, since its products need only a price.
 */
export function AddMenu() {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && (setOpen(false), box.current?.querySelector<HTMLElement>('button')?.focus());
    window.addEventListener('pointerdown', away);
    window.addEventListener('keydown', esc);
    // the keyboard goes into the menu as it opens
    box.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    return () => (window.removeEventListener('pointerdown', away), window.removeEventListener('keydown', esc));
  }, [open]);
  // ↑ ↓ Home End move along the ways; Tab out of the menu closes it (it must not stay open over the page)
  const onKey = (e: React.KeyboardEvent) => {
    const items = [...(box.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])];
    const i = items.indexOf(document.activeElement as HTMLElement);
    const to = e.key === 'ArrowDown' ? (i + 1) % items.length : e.key === 'ArrowUp' ? (i - 1 + items.length) % items.length : e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : -1;
    if (to < 0 || !items.length) return;
    e.preventDefault();
    items[to].focus();
  };
  const onBlur = (e: React.FocusEvent) => open && !box.current?.contains(e.relatedTarget as Node) && setOpen(false);
  const ways = [
    { href: hashOf({ page: 'library' }), Icon: Library, ...W.library },
    { href: hashOf({ page: 'import' }), Icon: FileSpreadsheet, ...W.import },
    { href: hashOf({ page: 'products', id: 'new' }), Icon: PencilLine, ...W.own },
  ];
  return (
    <div className="adm-add-menu" ref={box} onBlur={onBlur}>
      <button type="button" className="adm-btn adm-primary" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen(!open)}>
        <Plus size={18} aria-hidden="true" />
        {T.admin.products.add}
        <ChevronDown size={16} aria-hidden="true" className="adm-add-caret" />
      </button>
      {open && (
        <div className="adm-pop" role="menu" onKeyDown={onKey}>
          {ways.map(({ href, Icon, title, text }) => (
            <a key={href} role="menuitem" href={href} onClick={() => setOpen(false)}>
              <span className="adm-pop-icon">
                <Icon size={18} aria-hidden="true" />
              </span>
              <span>
                <b>{title}</b>
                <small>{text}</small>
              </span>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
