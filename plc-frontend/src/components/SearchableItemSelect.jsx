import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export default function SearchableItemSelect({
  value,
  options,
  placeholder = 'Select item…',
  ariaLabel = 'Select item',
  onChange,
  onNewItem,
}) {
  const triggerRef = useRef(null);
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const boxRef = useRef(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);
  const [pos, setPos] = useState({ left: 8, top: 8, bottom: undefined, width: 420, maxHeight: 320 });

  const selectedLabel = useMemo(() => {
    const found = options.find((o) => o.value === value);
    return found ? found.label : placeholder;
  }, [options, value, placeholder]);

  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const hits = options.filter(
      (o) => o.value && words.every((w) => o.label.toLowerCase().includes(w))
    );
    return [...hits, { value: '__new', label: '＋ New item…' }];
  }, [options, query]);

  const computePos = () => {
    if (!triggerRef.current) return;
    const r = triggerRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const w = Math.min(Math.max(r.width, 420), vw - 16);
    const below = vh - r.bottom - 8;
    const above = r.top - 8;
    const up = below < 260 && above > below;
    const maxHeight = Math.min(360, up ? above : below);
    setPos({
      width: w,
      left: Math.max(8, Math.min(r.left, vw - w - 8)),
      top: up ? undefined : r.bottom + 2,
      bottom: up ? vh - r.top + 2 : undefined,
      maxHeight,
    });
  };

  const openPicker = (firstChar = '') => {
    computePos();
    setQuery(firstChar);
    const curIdx = shown.findIndex((o) => o.value === value);
    setActiveIdx(firstChar ? 0 : curIdx >= 0 ? curIdx : 0);
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return undefined;
    const t = setTimeout(() => {
      if (inputRef.current) inputRef.current.focus({ preventScroll: true });
    }, 0);
    const onDocDown = (e) => {
      if (
        boxRef.current &&
        !boxRef.current.contains(e.target) &&
        triggerRef.current &&
        !triggerRef.current.contains(e.target)
      ) {
        setOpen(false);
      }
    };
    const onScroll = (e) => {
      if (boxRef.current && !boxRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocDown, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', computePos);
    return () => {
      clearTimeout(t);
      document.removeEventListener('mousedown', onDocDown, true);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', computePos);
    };
  }, [open]);

  const pickOption = (opt) => {
    setOpen(false);
    setTimeout(() => triggerRef.current?.focus(), 0);
    if (opt.value === '__new') {
      if (onNewItem) onNewItem();
    } else {
      onChange(opt.value);
    }
  };

  const handleTriggerKeyDown = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const ch = e.key.length === 1 && e.key !== ' ';
    if (ch || ['Enter', ' ', 'ArrowDown', 'ArrowUp'].includes(e.key)) {
      e.preventDefault();
      openPicker(ch ? e.key : '');
    }
  };

  const handleInputKeyDown = (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(shown.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (shown[activeIdx]) pickOption(shown[activeIdx]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    } else if (e.key === 'Tab') {
      setOpen(false);
    }
  };

  const hitsCount = shown.length - 1;

  return (
    <div style={{ gridColumn: '1 / -1' }}>
      <button
        ref={triggerRef}
        type="button"
        className="ipick-trigger"
        aria-label={ariaLabel}
        aria-expanded={open}
        onClick={() => (open ? setOpen(false) : openPicker(''))}
        onKeyDown={handleTriggerKeyDown}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {selectedLabel}
        </span>
        <span style={{ color: 'var(--text3)', fontSize: 11 }}>▾</span>
      </button>

      {open &&
        createPortal(
          <div
            ref={boxRef}
            className="ipick"
            style={{
              width: pos.width,
              left: pos.left,
              top: pos.top,
              bottom: pos.bottom,
              maxHeight: pos.maxHeight,
            }}
          >
            <input
              ref={inputRef}
              type="text"
              value={query}
              placeholder="Search code, name or weight"
              aria-label="Search items"
              autoComplete="off"
              onChange={(e) => {
                setQuery(e.target.value);
                setActiveIdx(0);
              }}
              onKeyDown={handleInputKeyDown}
            />
            <ul ref={listRef} role="listbox">
              {hitsCount === 0 && (
                <li className="none">No matching item</li>
              )}
              {shown.map((o, idx) => (
                <li
                  key={o.value}
                  role="option"
                  aria-selected={idx === activeIdx}
                  className={idx === activeIdx ? 'on' : ''}
                  onMouseMove={() => setActiveIdx(idx)}
                  onClick={() => pickOption(o)}
                >
                  {o.label}
                </li>
              ))}
            </ul>
          </div>,
          document.fullscreenElement || document.body
        )}
    </div>
  );
}
