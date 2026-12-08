"use client";

import {type CSSProperties, type TouchEvent as ReactTouchEvent, useCallback, useEffect, useRef, useState} from "react";
import {FaChevronLeft, FaChevronRight, FaDownload, FaXmark} from "react-icons/fa6";
import {FaExternalLinkAlt} from "react-icons/fa";
import MediaImage from "@/components/MediaImage";
import {isVideoFile} from "@/lib/core";
import type {AlbumItem} from "@/types/album";

type Props = {
    items: AlbumItem[];
    index: number;
    onIndexChange: (index: number) => void;
    onClose: () => void;
    /** Downloads the original; the button is hidden without it. */
    onDownload?: (item: AlbumItem) => void;
};

type Zoom = {scale: number; x: number; y: number};
const NO_ZOOM: Zoom = {scale: 1, x: 0, y: 0};
const MAX_ZOOM = 4;
const SLIDE_MS = 260;

type Gesture =
    | {kind: "swipe"; startX: number; startY: number; startTime: number; axis: "x" | "y" | null}
    | {kind: "pan"; startX: number; startY: number; origin: Zoom}
    | {kind: "pinch"; startDistance: number; origin: Zoom; centerX: number; centerY: number};

const distance = (touches: React.TouchList) =>
    Math.hypot(touches[0].clientX - touches[1].clientX, touches[0].clientY - touches[1].clientY);

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

/**
 * Full-screen viewer for album media. Swipe sideways to browse, swipe down to close, pinch or double-tap
 * to zoom. Arrow keys and Escape work on desktop, and the phone's back button closes it.
 */
export default function AlbumLightbox({items, index, onIndexChange, onClose, onDownload}: Props) {
    const viewport = useRef<HTMLDivElement>(null);
    const gesture = useRef<Gesture | null>(null);
    const lastTap = useRef(0);
    const [offset, setOffset] = useState({x: 0, y: 0});
    const [animating, setAnimating] = useState(false);
    const [zoom, setZoom] = useState<Zoom>(NO_ZOOM);
    const [chrome, setChrome] = useState(true);

    const current = items[index];
    const hasPrevious = index > 0;
    const hasNext = index < items.length - 1;
    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;

    const width = () => viewport.current?.clientWidth ?? window.innerWidth;

    // A slide finishing after the viewer closed would reopen it, so the timer dies with the viewer.
    const slideTimer = useRef<number | null>(null);
    useEffect(() => () => {
        if (slideTimer.current !== null) window.clearTimeout(slideTimer.current);
    }, []);

    const go = useCallback((delta: -1 | 1) => {
        if (animating) return;
        if ((delta < 0 && !hasPrevious) || (delta > 0 && !hasNext)) {
            setAnimating(true);
            setOffset({x: 0, y: 0});
            return;
        }
        setZoom(NO_ZOOM);
        setAnimating(true);
        setOffset({x: -delta * width(), y: 0});
        slideTimer.current = window.setTimeout(() => {
            slideTimer.current = null;
            setAnimating(false);
            setOffset({x: 0, y: 0});
            onIndexChange(index + delta);
        }, SLIDE_MS);
    }, [animating, hasPrevious, hasNext, index, onIndexChange]);

    // Lock page scroll, keyboard navigation and the back button.
    useEffect(() => {
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        window.history.pushState({...window.history.state, albumLightbox: true}, "");
        const onPop = () => onCloseRef.current();
        window.addEventListener("popstate", onPop);
        return () => {
            document.body.style.overflow = previousOverflow;
            window.removeEventListener("popstate", onPop);
            if (window.history.state?.albumLightbox) window.history.back();
        };
    }, []);

    useEffect(() => {
        const onKey = (event: KeyboardEvent) => {
            if (event.key === "Escape") onCloseRef.current();
            if (event.key === "ArrowRight") go(1);
            if (event.key === "ArrowLeft") go(-1);
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [go]);

    useEffect(() => setZoom(NO_ZOOM), [index]);

    const onTouchStart = (event: ReactTouchEvent) => {
        if (animating) return;
        if (event.touches.length === 2) {
            const rect = viewport.current!.getBoundingClientRect();
            gesture.current = {
                kind: "pinch",
                startDistance: distance(event.touches),
                origin: zoom,
                centerX: (event.touches[0].clientX + event.touches[1].clientX) / 2 - rect.left - rect.width / 2,
                centerY: (event.touches[0].clientY + event.touches[1].clientY) / 2 - rect.top - rect.height / 2,
            };
            setOffset({x: 0, y: 0});
            return;
        }
        const touch = event.touches[0];
        gesture.current = zoom.scale > 1
            ? {kind: "pan", startX: touch.clientX, startY: touch.clientY, origin: zoom}
            : {kind: "swipe", startX: touch.clientX, startY: touch.clientY, startTime: Date.now(), axis: null};
    };

    const onTouchMove = (event: ReactTouchEvent) => {
        const active = gesture.current;
        if (!active) return;
        if (active.kind === "pinch") {
            if (event.touches.length < 2) return;
            const scale = clamp(active.origin.scale * distance(event.touches) / active.startDistance, 1, MAX_ZOOM);
            // Keep the point between the fingers in place while scaling.
            const ratio = scale / active.origin.scale;
            setZoom({
                scale,
                x: active.centerX - (active.centerX - active.origin.x) * ratio,
                y: active.centerY - (active.centerY - active.origin.y) * ratio,
            });
            return;
        }
        const touch = event.touches[0];
        const dx = touch.clientX - active.startX;
        const dy = touch.clientY - active.startY;
        if (active.kind === "pan") {
            setZoom({...active.origin, x: active.origin.x + dx, y: active.origin.y + dy});
            return;
        }
        if (!active.axis && Math.hypot(dx, dy) > 8) active.axis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
        if (active.axis === "x") {
            // Resist at the first and last item.
            const resisted = (dx > 0 && !hasPrevious) || (dx < 0 && !hasNext) ? dx / 3 : dx;
            setOffset({x: resisted, y: 0});
        } else if (active.axis === "y") {
            setOffset({x: 0, y: Math.max(0, dy)});
        }
    };

    const onTouchEnd = (event: ReactTouchEvent) => {
        const active = gesture.current;
        if (!active) return;
        if (active.kind === "pinch") {
            gesture.current = null;
            if (zoom.scale < 1.05) setZoom(NO_ZOOM);
            return;
        }
        gesture.current = null;
        const touch = event.changedTouches[0];
        const dx = touch.clientX - active.startX;
        const dy = touch.clientY - active.startY;
        if (active.kind === "pan" && Math.hypot(dx, dy) > 8) {
            setZoom(previous => clampPan(previous, viewport.current));
            return;
        }
        const elapsed = active.kind === "swipe" ? Math.max(1, Date.now() - active.startTime) : 1;
        const axis = active.kind === "swipe" ? active.axis : null;

        if (axis === "x") {
            const fast = Math.abs(dx) / elapsed > 0.45;
            if (Math.abs(dx) > width() * 0.18 || (fast && Math.abs(dx) > 30)) go(dx < 0 ? 1 : -1);
            else snapBack();
            return;
        }
        if (axis === "y") {
            if (dy > 110 || (dy > 40 && dy / elapsed > 0.5)) onClose();
            else snapBack();
            return;
        }
        // A tap: double-tap zooms, a single tap toggles the controls.
        const now = Date.now();
        if (now - lastTap.current < 280) {
            lastTap.current = 0;
            toggleZoom(touch.clientX, touch.clientY);
        } else {
            lastTap.current = now;
            window.setTimeout(() => {
                if (lastTap.current === now) setChrome(visible => !visible);
            }, 290);
        }
    };

    const snapBack = () => {
        setAnimating(true);
        setOffset({x: 0, y: 0});
        window.setTimeout(() => setAnimating(false), SLIDE_MS);
    };

    const toggleZoom = (clientX: number, clientY: number) => {
        if (isVideoFile(current.type)) return;
        if (zoom.scale > 1) {
            setZoom(NO_ZOOM);
            return;
        }
        const rect = viewport.current!.getBoundingClientRect();
        const scale = 2.5;
        const pointX = clientX - rect.left - rect.width / 2;
        const pointY = clientY - rect.top - rect.height / 2;
        setZoom(clampPan({scale, x: -pointX * (scale - 1), y: -pointY * (scale - 1)}, viewport.current));
    };

    // End of a "nothing to go to" bounce.
    useEffect(() => {
        if (!animating || offset.x !== 0) return;
        const timer = window.setTimeout(() => setAnimating(false), SLIDE_MS);
        return () => window.clearTimeout(timer);
    }, [animating, offset.x]);

    if (!current) return null;

    const dragging = gesture.current !== null && !animating;
    const fade = offset.y > 0 ? Math.max(0.35, 1 - offset.y / 400) : 1;
    const trackStyle: CSSProperties = {
        transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
        transition: dragging || !animating ? "none" : `transform ${SLIDE_MS}ms cubic-bezier(.2,.7,.3,1)`,
    };
    const name = current.originalName || current.description || current.uniqueId;

    return (
        <div role="dialog" aria-modal="true" aria-label="Media viewer"
             className="fixed inset-0 z-[100] select-none bg-black text-zinc-100"
             style={{backgroundColor: `rgba(0,0,0,${fade})`}}>
            <div ref={viewport} className="absolute inset-0 touch-none overflow-hidden"
                 onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} onTouchCancel={() => {
                     gesture.current = null;
                     snapBack();
                 }}
                 onDoubleClick={event => toggleZoom(event.clientX, event.clientY)}>
                <div className="absolute inset-0" style={trackStyle}>
                    {[-1, 0, 1].map(relative => {
                        const item = items[index + relative];
                        if (!item) return null;
                        return (
                            <div key={item.uniqueId} className="absolute inset-0 flex items-center justify-center"
                                 style={{transform: `translateX(${relative * 100}%)`}}
                                 onClick={event => {
                                     // Desktop: a click beside the media closes the viewer.
                                     if (event.target === event.currentTarget && window.matchMedia("(pointer: fine)").matches) onClose();
                                 }}>
                                <Slide item={item} active={relative === 0} zoom={relative === 0 ? zoom : NO_ZOOM}
                                       zooming={gesture.current?.kind === "pinch" || gesture.current?.kind === "pan"}/>
                            </div>
                        );
                    })}
                </div>
            </div>

            <div className={`pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/80 to-transparent pb-8 transition-opacity duration-200 ${chrome ? "opacity-100" : "opacity-0"}`}
                 style={{paddingTop: "max(env(safe-area-inset-top), 0.5rem)"}}>
                <div className="flex items-center gap-2 px-2 sm:px-4">
                    <div className="min-w-0 flex-1 pl-1">
                        <p className="text-sm font-medium tabular-nums">{index + 1} / {items.length}</p>
                        <p className="truncate text-[11px] text-zinc-400">
                            {name}
                            {current.date ? ` · ${new Date(current.date).toLocaleString(undefined, {dateStyle: "medium", timeStyle: "short"})}` : ""}
                            {current.uploaderName ? ` · ${current.uploaderName}` : ""}
                        </p>
                    </div>
                    <div className={`flex shrink-0 items-center gap-1 ${chrome ? "pointer-events-auto" : ""}`}>
                        {onDownload && (
                            <ToolbarButton label="Download original" onClick={() => onDownload(current)}><FaDownload/></ToolbarButton>
                        )}
                        {current.source === "GALLERY" && current.portalUrl && (
                            <ToolbarButton label="Open media page" onClick={() => window.open(current.portalUrl ?? undefined, "_blank", "noopener")}>
                                <FaExternalLinkAlt/>
                            </ToolbarButton>
                        )}
                        <ToolbarButton label="Close viewer" onClick={onClose}><FaXmark className="h-5 w-5"/></ToolbarButton>
                    </div>
                </div>
            </div>

            {hasPrevious && (
                <ToolbarButton label="Previous" onClick={() => go(-1)}
                               className={`absolute left-3 top-1/2 hidden -translate-y-1/2 sm:flex ${chrome ? "" : "sm:hidden"}`}>
                    <FaChevronLeft className="h-5 w-5"/>
                </ToolbarButton>
            )}
            {hasNext && (
                <ToolbarButton label="Next" onClick={() => go(1)}
                               className={`absolute right-3 top-1/2 hidden -translate-y-1/2 sm:flex ${chrome ? "" : "sm:hidden"}`}>
                    <FaChevronRight className="h-5 w-5"/>
                </ToolbarButton>
            )}
        </div>
    );
}

function ToolbarButton({label, onClick, className, children}: {
    label: string;
    onClick: () => void;
    className?: string;
    children: React.ReactNode;
}) {
    return (
        <button type="button" aria-label={label} title={label}
                onClick={event => {
                    event.stopPropagation();
                    onClick();
                }}
                onTouchStart={event => event.stopPropagation()}
                onTouchEnd={event => event.stopPropagation()}
                className={`pointer-events-auto flex h-11 w-11 items-center justify-center rounded-full bg-black/40 text-zinc-100 outline-none backdrop-blur transition-colors hover:bg-white/15 focus-visible:ring-2 focus-visible:ring-zinc-400 ${className ?? ""}`}>
            {children}
        </button>
    );
}

function Slide({item, active, zoom, zooming}: {item: AlbumItem; active: boolean; zoom: Zoom; zooming: boolean}) {
    const [loaded, setLoaded] = useState(false);
    const video = isVideoFile(item.type);
    const ratio = item.width && item.height ? `${item.width} / ${item.height}` : undefined;

    if (video) {
        return active ? (
            <video key={item.uniqueId} src={item.rawUrl} poster={item.posterUrl ?? item.thumbUrl ?? undefined}
                   controls autoPlay playsInline className="max-h-full max-w-full"
                   onTouchStart={event => event.stopPropagation()} onTouchEnd={event => event.stopPropagation()}/>
        ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={item.posterUrl ?? item.thumbUrl ?? ""} alt="" className="max-h-full max-w-full object-contain opacity-60"/>
        );
    }

    const full = item.previewUrl ?? item.rawUrl;
    const imageStyle: CSSProperties = {
        transform: `translate3d(${zoom.x}px, ${zoom.y}px, 0) scale(${zoom.scale})`,
        transition: zooming ? "none" : "transform 200ms ease-out",
        aspectRatio: ratio,
    };

    return (
        <div className="relative flex h-full w-full items-center justify-center">
            {item.thumbUrl && !loaded && (
                // Sharp enough to look at while the full preview loads.
                // eslint-disable-next-line @next/next/no-img-element
                <img src={item.thumbUrl} alt="" aria-hidden="true" style={{aspectRatio: ratio}}
                     className="absolute max-h-full max-w-full object-contain blur-[2px]"/>
            )}
            <MediaImage type={item.previewUrl ? "jpg" : item.type} src={full} alt={item.originalName || item.description || ""}
                        draggable={false} onLoad={() => setLoaded(true)} loading={active ? "eager" : "lazy"}
                        style={imageStyle}
                        className={`relative max-h-full max-w-full object-contain will-change-transform ${loaded || !item.thumbUrl ? "opacity-100" : "opacity-0"}`}/>
        </div>
    );
}

/** Keeps a zoomed image from being dragged entirely off screen. */
function clampPan(zoom: Zoom, viewport: HTMLDivElement | null): Zoom {
    if (!viewport || zoom.scale <= 1) return NO_ZOOM;
    const maxX = (viewport.clientWidth * (zoom.scale - 1)) / 2;
    const maxY = (viewport.clientHeight * (zoom.scale - 1)) / 2;
    return {scale: zoom.scale, x: clamp(zoom.x, -maxX, maxX), y: clamp(zoom.y, -maxY, maxY)};
}
