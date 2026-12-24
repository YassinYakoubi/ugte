"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { FocusEvent, MouseEvent, PointerEvent } from "react";

const MIN = 0.12;
const MAX = 1.6;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
type View = { x: number; y: number; k: number };

export function useBoardCamera(contentKey: string) {
  const shellRef = useRef<HTMLElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const travelled = useRef(0);
  const touched = useRef(false);
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 });
  const [animate, setAnimate] = useState(false);
  const [height, setHeight] = useState<number | string>("100dvh");
  const [minBoardHeight, setMinBoardHeight] = useState(520);

  // Zoom while keeping the point (px, py) of the viewport still.
  const zoomAt = useCallback((factor: number, px: number, py: number, dx = 0, dy = 0) => {
    touched.current = true;
    setView(v => {
      const k = clamp(v.k * factor, MIN, MAX);
      return { k, x: px - (px - v.x) * (k / v.k) + dx, y: py - (py - v.y) * (k / v.k) + dy };
    });
  }, []);

  const fit = useCallback(() => {
    const vp = viewportRef.current, board = boardRef.current;
    if (!vp || !board) return;
    const k = clamp(Math.min((vp.clientWidth - 24) / board.offsetWidth, (vp.clientHeight - 76) / board.offsetHeight), MIN, 1);
    touched.current = false;
    setView({ k, x: (vp.clientWidth - board.offsetWidth * k) / 2, y: 12 });
  }, []);

  useEffect(() => {
    const vp = viewportRef.current, board = boardRef.current, shell = shellRef.current;
    if (!vp || !board || !shell) return;
    // Fill the screen below whatever app chrome sits above the board.
    const measureShell = () => setHeight(Math.max(480, window.innerHeight - (shell.getBoundingClientRect().top + window.scrollY)));
    const measureBoard = () => {
      setMinBoardHeight(Math.round(Math.max(520, board.offsetWidth * (vp.clientHeight - 76) / Math.max(1, vp.clientWidth - 24))));
      if (!touched.current) fit();
    };
    measureShell();
    const observer = new ResizeObserver(measureBoard);
    observer.observe(vp);
    observer.observe(board);
    window.addEventListener("resize", measureShell);
    return () => { observer.disconnect(); window.removeEventListener("resize", measureShell); };
  }, [fit]);

  useEffect(() => { touched.current = false; fit(); }, [contentKey, fit]);

  // Native listener: React's onWheel is passive, so it cannot stop page zoom.
  useEffect(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setAnimate(false);
      const r = vp.getBoundingClientRect();
      if (e.ctrlKey || e.metaKey) zoomAt(Math.exp(-clamp(e.deltaY, -50, 50) * 0.01), e.clientX - r.left, e.clientY - r.top);
      else {
        touched.current = true;
        const dx = e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
        const dy = e.shiftKey && !e.deltaX ? 0 : e.deltaY;
        setView(v => ({ ...v, x: v.x - dx, y: v.y - dy }));
      }
    };
    vp.addEventListener("wheel", onWheel, { passive: false });
    return () => vp.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  const release = (e: PointerEvent) => { pointers.current.delete(e.pointerId); };

  const handlers = {
    onPointerDown: (e: PointerEvent) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (!pointers.current.size) travelled.current = 0;
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      setAnimate(false);
    },
    onPointerMove: (e: PointerEvent) => {
      const prev = pointers.current.get(e.pointerId);
      if (!prev) return;
      const next = { x: e.clientX, y: e.clientY };
      const other = [...pointers.current].find(([id]) => id !== e.pointerId)?.[1];
      pointers.current.set(e.pointerId, next);
      travelled.current += Math.hypot(next.x - prev.x, next.y - prev.y);
      // A small wobble is still a tap, so cards stay clickable.
      if (!other && travelled.current < 6) return;
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.setPointerCapture(e.pointerId);
      if (other) {
        travelled.current += 6;
        const r = e.currentTarget.getBoundingClientRect();
        const before = Math.hypot(prev.x - other.x, prev.y - other.y);
        const after = Math.hypot(next.x - other.x, next.y - other.y);
        zoomAt(before ? after / before : 1, (prev.x + other.x) / 2 - r.left, (prev.y + other.y) / 2 - r.top, (next.x - prev.x) / 2, (next.y - prev.y) / 2);
      } else {
        touched.current = true;
        setView(v => ({ ...v, x: v.x + next.x - prev.x, y: v.y + next.y - prev.y }));
      }
    },
    onPointerUp: release,
    onPointerCancel: release,
    onPointerLeave: release,
    onClickCapture: (e: MouseEvent) => {
      if (travelled.current >= 6 && e.detail > 0) { e.preventDefault(); e.stopPropagation(); }
    },
    // Keyboard users: bring the focused card into view.
    onFocus: (e: FocusEvent) => {
      const el = e.target as HTMLElement, vp = viewportRef.current;
      if (!vp || el === vp || !el.matches(":focus-visible")) return;
      const a = el.getBoundingClientRect(), b = vp.getBoundingClientRect();
      if (a.left >= b.left && a.right <= b.right && a.top >= b.top && a.bottom <= b.bottom) return;
      touched.current = true;
      setView(v => ({ ...v, x: v.x + b.left + 16 - a.left, y: v.y + b.top + 16 - a.top }));
    },
    onScroll: () => viewportRef.current?.scrollTo(0, 0),
  };

  const zoomBy = (factor: number) => {
    const vp = viewportRef.current;
    if (!vp) return;
    setAnimate(true);
    zoomAt(factor, vp.clientWidth / 2, vp.clientHeight / 2);
  };

  const focusStage = (id: string) => {
    const vp = viewportRef.current;
    const el = boardRef.current?.querySelector<HTMLElement>(`[data-stage-id="${id}"]`);
    if (!vp || !el) return;
    const k = clamp((vp.clientWidth - 32) / el.offsetWidth, MIN, 1.2);
    touched.current = true;
    setAnimate(true);
    setView({ k, x: vp.clientWidth / 2 - (el.offsetLeft + el.offsetWidth / 2) * k, y: 12 - el.offsetTop * k });
  };

  return {
    shellRef, viewportRef, boardRef, view, animate, height, minBoardHeight, handlers, zoomBy, focusStage,
    fit: () => { setAnimate(true); fit(); },
  };
}
