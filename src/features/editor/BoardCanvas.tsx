import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  applyPinchGesture,
  fitBoardToViewport,
  renderBoard,
  screenToWorld,
  zoomCameraAtPoint,
  type Camera,
  type ScreenPoint,
} from '../../canvas';
import { formatDimensionsCm, getPhysicalDimensions, hitTest, type Pin } from '../../domain/boards';
import {
  analyzeBeadConnectivity,
  expandPinIdsWithSymmetry,
  getInterpolatedPinIds,
  getShapePinIds,
  getSymmetryPins,
} from '../../domain/drawing';
import {
  getActiveColorMap,
  getActivePalette,
  getAvailableColorIdSet,
  getEffectiveHighlightColorId,
  useEditorStore,
  usePaletteStore,
  useTracingStore,
} from '../../store';
import { sampleTracingColorAtWorldPoint, TracingFloatingBar } from '../tracing';

type InteractionMode =
  | 'idle'
  | 'pan'
  | 'pinch'
  | 'pinch-cooldown'
  | 'tracing-drag'
  | 'tracing-pinch'
  | 'move-design'
  | 'draw'
  | 'erase'
  | 'shape';

interface BoardCanvasProps {
  readonly onOpenTracingModal: () => void;
}

export function BoardCanvas({ onOpenTracingModal }: BoardCanvasProps) {
  const board = useEditorStore((s) => s.board);
  const beadSize = useEditorStore((s) => s.beadSize);
  const beads = useEditorStore((s) => s.beads);
  const tool = useEditorStore((s) => s.tool);
  const shapeFilled = useEditorStore((s) => s.shapeFilled);
  const symmetry = useEditorStore((s) => s.symmetry);
  const viewMode = useEditorStore((s) => s.viewMode);
  const boardTheme = useEditorStore((s) => s.boardTheme);
  const showSymbols = useEditorStore((s) => s.showSymbols);
  const showGuides = useEditorStore((s) => s.showGuides);
  const highlightDisconnected = useEditorStore((s) => s.highlightDisconnected);
  const setHighlightDisconnected = useEditorStore((s) => s.setHighlightDisconnected);
  const activeColorId = useEditorStore((s) => s.activeColorId);

  const activePaletteId = usePaletteStore((s) => s.activePaletteId);
  const customPalettes = usePaletteStore((s) => s.customPalettes);
  const hoveredHighlightColorId = usePaletteStore((s) => s.hoveredHighlightColorId);
  const pinnedHighlightColorId = usePaletteStore((s) => s.pinnedHighlightColorId);
  const completedAssemblyColorIds = usePaletteStore((s) => s.completedAssemblyColorIds);
  const setPinnedHighlightColor = usePaletteStore((s) => s.setPinnedHighlightColor);
  const completeAndAdvanceAssembly = usePaletteStore((s) => s.completeAndAdvanceAssembly);
  const clearHighlight = usePaletteStore((s) => s.clearHighlight);

  const tracingImage = useTracingStore((s) => s.image);
  const isAdjustingTracing = useTracingStore((s) => s.isAdjusting);
  const moveTracingImage = useTracingStore((s) => s.moveImage);
  const zoomTracingImage = useTracingStore((s) => s.zoomImage);
  const rotateTracingImage = useTracingStore((s) => s.rotateImage);

  const [loadedTracingEl, setLoadedTracingEl] = useState<{
    src: string;
    element: HTMLImageElement;
  } | null>(null);

  useEffect(() => {
    if (!tracingImage) return;
    const src = tracingImage.src;
    let cancelled = false;
    const img = new Image();
    if (/^https?:\/\//i.test(src)) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      if (!cancelled) {
        setLoadedTracingEl({ src, element: img });
      }
    };
    img.onerror = () => {
      if (cancelled || !img.crossOrigin) return;
      const fallback = new Image();
      fallback.onload = () => {
        if (!cancelled) {
          setLoadedTracingEl({ src, element: fallback });
        }
      };
      fallback.src = src;
    };
    img.src = src;
    return () => {
      cancelled = true;
    };
  }, [tracingImage]);

  const activeTracingElement =
    tracingImage && loadedTracingEl && loadedTracingEl.src === tracingImage.src
      ? loadedTracingEl.element
      : null;

  const colorMap = useMemo(
    () => getActiveColorMap({ activePaletteId, customPalettes }),
    [activePaletteId, customPalettes],
  );
  const rawHighlightedColorId = getEffectiveHighlightColorId({
    hoveredHighlightColorId,
    pinnedHighlightColorId,
  });
  const highlightedColorId = useMemo(() => {
    if (!rawHighlightedColorId) return null;
    for (const colorId of Object.values(beads)) {
      if (colorId === rawHighlightedColorId) return rawHighlightedColorId;
    }
    return null;
  }, [beads, rawHighlightedColorId]);

  const connectivity = useMemo(() => analyzeBeadConnectivity(board, beads), [board, beads]);
  const warningPinIdsSet = useMemo(() => {
    if (!highlightDisconnected || connectivity.warningPinIds.length === 0) return null;
    return new Set(connectivity.warningPinIds);
  }, [connectivity.warningPinIds, highlightDisconnected]);

  const orderedUsedColors = useMemo(() => {
    const counts = new Map<string, number>();
    for (const colorId of Object.values(beads)) {
      counts.set(colorId, (counts.get(colorId) ?? 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([id, count]) => ({ id, count, color: colorMap.get(id) }))
      .filter(
        (entry): entry is { id: string; count: number; color: NonNullable<typeof entry.color> } =>
          Boolean(entry.color),
      )
      .sort((a, b) => b.count - a.count);
  }, [beads, colorMap]);

  const beginStroke = useEditorStore((s) => s.beginStroke);
  const paintPins = useEditorStore((s) => s.paintPins);
  const previewMoveDesign = useEditorStore((s) => s.previewMoveDesign);
  const endStroke = useEditorStore((s) => s.endStroke);
  const cancelStroke = useEditorStore((s) => s.cancelStroke);
  const applyFill = useEditorStore((s) => s.applyFill);
  const applyShape = useEditorStore((s) => s.applyShape);
  const pickColor = useEditorStore((s) => s.pickColor);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [viewport, setViewport] = useState({ width: 800, height: 600 });
  const [camera, setCamera] = useState<Camera>(() => fitBoardToViewport(board, 800, 600));
  const cameraRef = useRef<Camera>(camera);
  useEffect(() => {
    cameraRef.current = camera;
  }, [camera]);
  const [spacePressed, setSpacePressed] = useState(false);
  const [isPanning, setIsPanning] = useState(false);

  // Active pointers for simultaneous 2-finger pinch-zoom + 2-finger pan/rotate
  const pointersRef = useRef<Map<number, ScreenPoint>>(new Map());
  const tracingPinchTwistRef = useRef<{ accumulatedDeg: number; unlocked: boolean }>({
    accumulatedDeg: 0,
    unlocked: false,
  });

  const interactionRef = useRef<{
    mode: InteractionMode;
    pointerId: number | null;
    lastScreenX: number;
    lastScreenY: number;
    lastPin: Pin | null;
    shapeStartPin: Pin | null;
    shapeCurrentPin: Pin | null;
  }>({
    mode: 'idle',
    pointerId: null,
    lastScreenX: 0,
    lastScreenY: 0,
    lastPin: null,
    shapeStartPin: null,
    shapeCurrentPin: null,
  });

  const hoverPinRef = useRef<Pin | null>(null);
  const previewPinIdsRef = useRef<string[]>([]);
  const rafIdRef = useRef<number | null>(null);

  const fitPadding = viewport.width < 520 ? 18 : 40;

  const fitScale = useMemo(
    () => fitBoardToViewport(board, viewport.width, viewport.height, fitPadding).scale,
    [board, viewport.width, viewport.height, fitPadding],
  );

  const handleFit = useCallback(() => {
    setCamera(fitBoardToViewport(board, viewport.width, viewport.height, fitPadding));
  }, [board, viewport.width, viewport.height, fitPadding]);

  // Refit automatically when board changes
  const prevBoardIdRef = useRef<string>(board.id);
  useEffect(() => {
    if (prevBoardIdRef.current !== board.id) {
      prevBoardIdRef.current = board.id;
      hoverPinRef.current = null;
      previewPinIdsRef.current = [];
      setCamera(fitBoardToViewport(board, viewport.width, viewport.height, fitPadding));
    }
  }, [board, viewport.width, viewport.height, fitPadding]);

  // Track container dimensions cleanly
  const hasMeasuredRef = useRef(false);
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateSize = (width: number, height: number) => {
      if (width <= 0 || height <= 0) return;
      setViewport({ width, height });
      if (!hasMeasuredRef.current) {
        hasMeasuredRef.current = true;
        const pad = width < 520 ? 18 : 40;
        setCamera(fitBoardToViewport(useEditorStore.getState().board, width, height, pad));
      }
    };

    const rect = el.getBoundingClientRect();
    updateSize(rect.width, rect.height);

    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (entry) {
        updateSize(entry.contentRect.width, entry.contentRect.height);
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Space bar pan shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.code === 'Space' &&
        !(e.target instanceof HTMLInputElement) &&
        !(e.target instanceof HTMLTextAreaElement) &&
        !(e.target instanceof HTMLButtonElement)
      ) {
        e.preventDefault();
        setSpacePressed(true);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpacePressed(false);
      }
    };
    const onBlur = () => setSpacePressed(false);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    };
  }, []);

  // Draw function scheduled via rAF
  const renderNow = useCallback(() => {
    rafIdRef.current = null;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.max(1, window.devicePixelRatio || 1);
    const targetW = Math.max(1, Math.floor(viewport.width * dpr));
    const targetH = Math.max(1, Math.floor(viewport.height * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const activeColor = colorMap.get(activeColorId);
    const hoverPins =
      hoverPinRef.current && tool !== 'pan' && tool !== 'move-design' && !isAdjustingTracing
        ? getSymmetryPins(board, hoverPinRef.current, symmetry)
        : [];

    const tracingLayer =
      tracingImage && tracingImage.visible && activeTracingElement
        ? {
            element: activeTracingElement,
            centerX: tracingImage.centerX,
            centerY: tracingImage.centerY,
            width: tracingImage.baseWorldWidth * tracingImage.scale,
            height: tracingImage.baseWorldHeight * tracingImage.scale,
            rotationDeg: tracingImage.rotationDeg,
            flipX: tracingImage.flipX,
            opacity: tracingImage.opacity,
            isAdjusting: isAdjustingTracing,
          }
        : null;

    renderBoard(ctx, {
      board,
      beads,
      palette: colorMap,
      camera,
      viewportWidth: viewport.width,
      viewportHeight: viewport.height,
      viewMode,
      boardTheme,
      showSymbols,
      showGuides,
      symmetry,
      hoverPins,
      previewPinIds: previewPinIdsRef.current,
      previewColorHex: activeColor?.hex ?? null,
      isEraserActive: tool === 'eraser' || interactionRef.current.mode === 'erase',
      highlightedColorId,
      warningPinIds: warningPinIdsSet,
      tracingLayer,
    });
  }, [
    activeColorId,
    activeTracingElement,
    beads,
    board,
    camera,
    colorMap,
    highlightedColorId,
    isAdjustingTracing,
    showGuides,
    showSymbols,
    symmetry,
    tool,
    tracingImage,
    viewMode,
    boardTheme,
    viewport,
    warningPinIdsSet,
  ]);

  const scheduleRender = useCallback(() => {
    if (rafIdRef.current !== null) return;
    rafIdRef.current = window.requestAnimationFrame(renderNow);
  }, [renderNow]);

  useEffect(() => {
    scheduleRender();
    return () => {
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [scheduleRender]);

  // Non-passive wheel listener for smooth cursor-centered zoom (board camera OR tracing image)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      if (useTracingStore.getState().isAdjusting) {
        const clampedDelta = Math.max(-120, Math.min(120, e.deltaY));
        const sensitivity = e.shiftKey ? 0.00015 : 0.0004;
        const tracingFactor = Math.exp(-clampedDelta * sensitivity);
        const world = screenToWorld(cameraRef.current, sx, sy);
        useTracingStore.getState().zoomImage(tracingFactor, world.x, world.y);
      } else {
        const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
        setCamera((prev) => zoomCameraAtPoint(prev, sx, sy, factor));
      }
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, []);

  const getLocalPoint = (clientX: number, clientY: number): ScreenPoint | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return { x: clientX - rect.left, y: clientY - rect.top };
  };

  const getPinAtLocalPoint = useCallback(
    (pt: ScreenPoint): Pin | null => {
      const world = screenToWorld(camera, pt.x, pt.y);
      return hitTest(board, world.x, world.y, 0.56);
    },
    [board, camera],
  );

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const pt = getLocalPoint(e.clientX, e.clientY);
    if (!pt) return;

    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    pointersRef.current.set(e.pointerId, pt);

    // 2+ fingers active -> pinch-zoom + 2-finger pan (tracing image if adjusting, else board camera)
    if (pointersRef.current.size >= 2) {
      if (
        interactionRef.current.mode === 'draw' ||
        interactionRef.current.mode === 'erase' ||
        interactionRef.current.mode === 'move-design'
      ) {
        cancelStroke();
      }
      if (interactionRef.current.mode === 'shape') {
        previewPinIdsRef.current = [];
      }
      hoverPinRef.current = null;
      tracingPinchTwistRef.current = { accumulatedDeg: 0, unlocked: false };
      interactionRef.current = {
        mode: isAdjustingTracing ? 'tracing-pinch' : 'pinch',
        pointerId: null,
        lastScreenX: 0,
        lastScreenY: 0,
        lastPin: null,
        shapeStartPin: null,
        shapeCurrentPin: null,
      };
      setIsPanning(true);
      scheduleRender();
      return;
    }

    if (interactionRef.current.mode === 'pinch-cooldown') {
      return;
    }

    const isMiddle = e.button === 1;
    const isRight = e.button === 2;
    const isLeft = e.button === 0;

    if (isMiddle || (isLeft && spacePressed)) {
      interactionRef.current = {
        mode: 'pan',
        pointerId: e.pointerId,
        lastScreenX: e.clientX,
        lastScreenY: e.clientY,
        lastPin: null,
        shapeStartPin: null,
        shapeCurrentPin: null,
      };
      setIsPanning(true);
      return;
    }

    // In tracing adjustment mode, left click / 1 finger moves ONLY the background image
    if (isAdjustingTracing && isLeft) {
      interactionRef.current = {
        mode: 'tracing-drag',
        pointerId: e.pointerId,
        lastScreenX: e.clientX,
        lastScreenY: e.clientY,
        lastPin: null,
        shapeStartPin: null,
        shapeCurrentPin: null,
      };
      setIsPanning(true);
      return;
    }

    if (isLeft && tool === 'move-design') {
      beginStroke();
      interactionRef.current = {
        mode: 'move-design',
        pointerId: e.pointerId,
        lastScreenX: e.clientX,
        lastScreenY: e.clientY,
        lastPin: null,
        shapeStartPin: null,
        shapeCurrentPin: null,
      };
      setIsPanning(true);
      return;
    }

    if (isLeft && tool === 'pan') {
      interactionRef.current = {
        mode: 'pan',
        pointerId: e.pointerId,
        lastScreenX: e.clientX,
        lastScreenY: e.clientY,
        lastPin: null,
        shapeStartPin: null,
        shapeCurrentPin: null,
      };
      setIsPanning(true);
      return;
    }

    if (!isLeft && !isRight) return;

    const pin = getPinAtLocalPoint(pt);
    if (!pin) {
      // Touching empty craft-mat area outside the pegboard pans naturally!
      if (e.pointerType === 'touch') {
        interactionRef.current = {
          mode: 'pan',
          pointerId: e.pointerId,
          lastScreenX: e.clientX,
          lastScreenY: e.clientY,
          lastPin: null,
          shapeStartPin: null,
          shapeCurrentPin: null,
        };
        setIsPanning(true);
      }
      return;
    }

    if (isRight || tool === 'eraser') {
      beginStroke();
      paintPins([pin.id], null);
      interactionRef.current = {
        mode: 'erase',
        pointerId: e.pointerId,
        lastScreenX: e.clientX,
        lastScreenY: e.clientY,
        lastPin: pin,
        shapeStartPin: null,
        shapeCurrentPin: null,
      };
      return;
    }

    if (tool === 'pencil') {
      beginStroke();
      paintPins([pin.id], activeColorId);
      interactionRef.current = {
        mode: 'draw',
        pointerId: e.pointerId,
        lastScreenX: e.clientX,
        lastScreenY: e.clientY,
        lastPin: pin,
        shapeStartPin: null,
        shapeCurrentPin: null,
      };
      return;
    }

    if (tool === 'fill') {
      applyFill(pin.id);
      return;
    }

    if (tool === 'eyedropper') {
      const pickedFromBead = pickColor(pin.id);
      if (!pickedFromBead && tracingImage && tracingImage.visible && activeTracingElement) {
        const paletteState = usePaletteStore.getState();
        const activePalette = getActivePalette(paletteState);
        const availableSet = getAvailableColorIdSet(paletteState, activePalette);
        const candidates = paletteState.onlyAvailableFilter
          ? activePalette.colors.filter((c) => availableSet.has(c.id))
          : activePalette.colors;
        const world = screenToWorld(camera, pt.x, pt.y);
        const matched = sampleTracingColorAtWorldPoint(
          activeTracingElement,
          tracingImage,
          world.x,
          world.y,
          candidates.length > 0 ? candidates : activePalette.colors,
        );
        if (matched) {
          useEditorStore.getState().setActiveColor(matched.id);
        }
      }
      return;
    }

    if (tool === 'line' || tool === 'rectangle' || tool === 'circle') {
      const rawIds = getShapePinIds(board, pin, pin, tool, shapeFilled);
      previewPinIdsRef.current = expandPinIdsWithSymmetry(board, rawIds, symmetry);
      interactionRef.current = {
        mode: 'shape',
        pointerId: e.pointerId,
        lastScreenX: e.clientX,
        lastScreenY: e.clientY,
        lastPin: pin,
        shapeStartPin: pin,
        shapeCurrentPin: pin,
      };
      scheduleRender();
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const interaction = interactionRef.current;
    const pt = getLocalPoint(e.clientX, e.clientY);
    if (!pt) return;

    // Multi-touch pinch + 2-finger pan (board camera OR tracing image)
    if (
      (interaction.mode === 'pinch' || interaction.mode === 'tracing-pinch') &&
      pointersRef.current.has(e.pointerId)
    ) {
      const entries = Array.from(pointersRef.current.entries());
      if (entries.length >= 2) {
        const [idA, prevA] = entries[0];
        const [idB, prevB] = entries[1];
        pointersRef.current.set(e.pointerId, pt);
        const nextA = idA === e.pointerId ? pt : prevA;
        const nextB = idB === e.pointerId ? pt : prevB;

        if (interaction.mode === 'tracing-pinch') {
          const prevMidX = (prevA.x + prevB.x) / 2;
          const prevMidY = (prevA.y + prevB.y) / 2;
          const nextMidX = (nextA.x + nextB.x) / 2;
          const nextMidY = (nextA.y + nextB.y) / 2;
          const prevDist = Math.hypot(prevB.x - prevA.x, prevB.y - prevA.y);
          const nextDist = Math.hypot(nextB.x - nextA.x, nextB.y - nextA.y);

          moveTracingImage(
            (nextMidX - prevMidX) / camera.scale,
            (nextMidY - prevMidY) / camera.scale,
          );
          if (prevDist > 4) {
            const anchorWorld = screenToWorld(camera, nextMidX, nextMidY);
            zoomTracingImage(nextDist / prevDist, anchorWorld.x, anchorWorld.y);

            const prevAngle = Math.atan2(prevB.y - prevA.y, prevB.x - prevA.x);
            const nextAngle = Math.atan2(nextB.y - nextA.y, nextB.x - nextA.x);
            let deltaAngle = nextAngle - prevAngle;
            if (deltaAngle > Math.PI) deltaAngle -= Math.PI * 2;
            if (deltaAngle < -Math.PI) deltaAngle += Math.PI * 2;
            const deltaDeg = (deltaAngle * 180) / Math.PI;

            const twist = tracingPinchTwistRef.current;
            if (!twist.unlocked) {
              twist.accumulatedDeg += deltaDeg;
              if (Math.abs(twist.accumulatedDeg) >= 6) {
                twist.unlocked = true;
              }
            } else if (Math.abs(deltaDeg) > 0.01) {
              rotateTracingImage(deltaDeg, anchorWorld.x, anchorWorld.y);
            }
          }
        } else {
          setCamera((prev) => applyPinchGesture(prev, prevA, prevB, nextA, nextB));
        }
      } else {
        pointersRef.current.set(e.pointerId, pt);
      }
      return;
    }

    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, pt);
    }

    if (interaction.mode === 'pinch-cooldown') {
      return;
    }

    if (interaction.mode === 'move-design' && interaction.pointerId === e.pointerId) {
      const dxWorld = (e.clientX - interaction.lastScreenX) / camera.scale;
      const dyWorld = (e.clientY - interaction.lastScreenY) / camera.scale;
      previewMoveDesign(dxWorld, dyWorld);
      return;
    }

    if (interaction.mode === 'tracing-drag' && interaction.pointerId === e.pointerId) {
      const dx = e.clientX - interaction.lastScreenX;
      const dy = e.clientY - interaction.lastScreenY;
      interaction.lastScreenX = e.clientX;
      interaction.lastScreenY = e.clientY;
      moveTracingImage(dx / camera.scale, dy / camera.scale);
      return;
    }

    if (interaction.mode === 'pan' && interaction.pointerId === e.pointerId) {
      const dx = e.clientX - interaction.lastScreenX;
      const dy = e.clientY - interaction.lastScreenY;
      interaction.lastScreenX = e.clientX;
      interaction.lastScreenY = e.clientY;
      setCamera((prev) => ({
        ...prev,
        offsetX: prev.offsetX + dx,
        offsetY: prev.offsetY + dy,
      }));
      return;
    }

    const pin = getPinAtLocalPoint(pt);
    if (e.pointerType !== 'touch' && hoverPinRef.current?.id !== pin?.id) {
      hoverPinRef.current = pin;
      scheduleRender();
    }

    if (interaction.pointerId !== e.pointerId || !pin) return;

    if (interaction.mode === 'draw' || interaction.mode === 'erase') {
      const colorToPaint = interaction.mode === 'draw' ? activeColorId : null;
      const ids = interaction.lastPin
        ? getInterpolatedPinIds(board, interaction.lastPin, pin)
        : [pin.id];
      interaction.lastPin = pin;
      paintPins(ids, colorToPaint);
      return;
    }

    if (
      interaction.mode === 'shape' &&
      interaction.shapeStartPin &&
      (tool === 'line' || tool === 'rectangle' || tool === 'circle')
    ) {
      if (interaction.shapeCurrentPin?.id !== pin.id) {
        interaction.shapeCurrentPin = pin;
        const rawIds = getShapePinIds(board, interaction.shapeStartPin, pin, tool, shapeFilled);
        previewPinIdsRef.current = expandPinIdsWithSymmetry(board, rawIds, symmetry);
        scheduleRender();
      }
    }
  };

  const finishInteraction = (pointerId: number, pointerType: string) => {
    pointersRef.current.delete(pointerId);
    const interaction = interactionRef.current;

    if (interaction.mode === 'pinch' || interaction.mode === 'tracing-pinch') {
      if (pointersRef.current.size > 0) {
        interaction.mode = 'pinch-cooldown';
      } else {
        interactionRef.current = {
          mode: 'idle',
          pointerId: null,
          lastScreenX: 0,
          lastScreenY: 0,
          lastPin: null,
          shapeStartPin: null,
          shapeCurrentPin: null,
        };
        setIsPanning(false);
      }
      return;
    }

    if (interaction.mode === 'pinch-cooldown') {
      if (pointersRef.current.size === 0) {
        interactionRef.current = {
          mode: 'idle',
          pointerId: null,
          lastScreenX: 0,
          lastScreenY: 0,
          lastPin: null,
          shapeStartPin: null,
          shapeCurrentPin: null,
        };
        setIsPanning(false);
      }
      return;
    }

    if (pointerType === 'touch' && hoverPinRef.current !== null) {
      hoverPinRef.current = null;
      scheduleRender();
    }

    if (interaction.pointerId !== pointerId) return;

    if (
      interaction.mode === 'draw' ||
      interaction.mode === 'erase' ||
      interaction.mode === 'move-design'
    ) {
      endStroke();
      if (interaction.mode === 'move-design') {
        setIsPanning(false);
      }
    } else if (
      interaction.mode === 'shape' &&
      interaction.shapeStartPin &&
      interaction.shapeCurrentPin &&
      (tool === 'line' || tool === 'rectangle' || tool === 'circle')
    ) {
      applyShape(interaction.shapeStartPin.id, interaction.shapeCurrentPin.id, tool);
      previewPinIdsRef.current = [];
      scheduleRender();
    } else if (interaction.mode === 'pan' || interaction.mode === 'tracing-drag') {
      setIsPanning(false);
    }

    interactionRef.current = {
      mode: 'idle',
      pointerId: null,
      lastScreenX: 0,
      lastScreenY: 0,
      lastPin: null,
      shapeStartPin: null,
      shapeCurrentPin: null,
    };
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (canvasRef.current?.hasPointerCapture(e.pointerId)) {
      canvasRef.current.releasePointerCapture(e.pointerId);
    }
    finishInteraction(e.pointerId, e.pointerType);
  };

  const handlePointerLeave = () => {
    if (hoverPinRef.current !== null) {
      hoverPinRef.current = null;
      scheduleRender();
    }
  };

  const zoomPercent = Math.round((camera.scale / Math.max(1, fitScale)) * 100);
  const beadCount = Object.keys(beads).length;
  const totalPins = board.pins.length;
  const dimsLabel = formatDimensionsCm(getPhysicalDimensions(board, beadSize));

  const cursorClass = isPanning
    ? 'cursor-grabbing'
    : spacePressed || tool === 'pan' || tool === 'move-design' || isAdjustingTracing
      ? 'cursor-grab'
      : tool === 'eyedropper'
        ? 'cursor-eyedropper'
        : 'cursor-crosshair';

  const pinnedColor = pinnedHighlightColorId ? colorMap.get(pinnedHighlightColorId) : undefined;
  const pinnedColorCount = pinnedHighlightColorId
    ? Object.values(beads).filter((id) => id === pinnedHighlightColorId).length
    : 0;
  const occupancyPercent = totalPins > 0 ? Math.round((beadCount / totalPins) * 100) : 0;

  const completedAssemblySet = useMemo(
    () => new Set(completedAssemblyColorIds),
    [completedAssemblyColorIds],
  );
  const orderedColorIds = useMemo(
    () => orderedUsedColors.map((entry) => entry.id),
    [orderedUsedColors],
  );
  const currentAssemblyIndex = pinnedHighlightColorId
    ? orderedColorIds.indexOf(pinnedHighlightColorId)
    : -1;
  const completedColorsCount = orderedUsedColors.filter((e) =>
    completedAssemblySet.has(e.id),
  ).length;
  const remainingPendingAfterCurrent = orderedUsedColors.filter(
    (e) => e.id !== pinnedHighlightColorId && !completedAssemblySet.has(e.id),
  ).length;

  const handleStepAssembly = (delta: -1 | 1) => {
    if (orderedColorIds.length === 0) return;
    const baseIdx = currentAssemblyIndex >= 0 ? currentAssemblyIndex : 0;
    const nextIdx = (baseIdx + delta + orderedColorIds.length) % orderedColorIds.length;
    setPinnedHighlightColor(orderedColorIds[nextIdx]);
  };

  const hasConnectivityWarning = connectivity.componentCount > 1;
  const connectivityBadgeText =
    connectivity.isolatedPinIds.length > 0
      ? `${connectivity.isolatedPinIds.length} ${connectivity.isolatedPinIds.length === 1 ? 'suelta' : 'sueltas'}`
      : `${connectivity.componentCount} piezas`;
  const connectivityDetailText =
    connectivity.isolatedPinIds.length > 0
      ? `${connectivity.isolatedPinIds.length} ${connectivity.isolatedPinIds.length === 1 ? 'cuenta suelta sin vecinas' : 'cuentas sueltas sin vecinas'} (se soltaría al planchar)`
      : `Diseño dividido en ${connectivity.componentCount} piezas separadas (${connectivity.detachedPinIds.length} cuentas desconectadas del cuerpo principal)`;

  return (
    <div ref={containerRef} className="canvas-stage">
      <TracingFloatingBar onChangeImage={onOpenTracingModal} />

      {pinnedColor && !isAdjustingTracing && (
        <div className="assembly-banner" role="status" aria-live="polite">
          <div className="assembly-banner-main">
            <span
              className="bead-swatch bead-swatch-sm"
              style={{ backgroundColor: pinnedColor.hex }}
              aria-hidden="true"
            />
            <span className="assembly-banner-text">
              Modo montaje: <strong>{pinnedColor.name}</strong> ({pinnedColor.code}) ·{' '}
              {pinnedColorCount} {pinnedColorCount === 1 ? 'cuenta' : 'cuentas'}
              {orderedColorIds.length > 1 && currentAssemblyIndex >= 0 && (
                <span className="assembly-step-meta">
                  {' '}
                  · {completedColorsCount}/{orderedColorIds.length} listos
                </span>
              )}
            </span>
          </div>

          <div className="assembly-banner-actions">
            {orderedColorIds.length > 1 && (
              <button
                type="button"
                className="assembly-nav-btn"
                aria-label="Color anterior en montaje"
                title="Color anterior"
                onClick={() => handleStepAssembly(-1)}
              >
                ◀
              </button>
            )}
            <button
              type="button"
              className="assembly-done-btn"
              onClick={() => {
                if (pinnedHighlightColorId) {
                  completeAndAdvanceAssembly(pinnedHighlightColorId, orderedColorIds);
                }
              }}
            >
              {remainingPendingAfterCurrent > 0 ? '✓ Hecho y siguiente' : '✓ Completar'}
            </button>
            {orderedColorIds.length > 1 && (
              <button
                type="button"
                className="assembly-nav-btn"
                aria-label="Siguiente color en montaje"
                title="Siguiente color"
                onClick={() => handleStepAssembly(1)}
              >
                ▶
              </button>
            )}
            <button type="button" className="assembly-clear-btn" onClick={clearHighlight}>
              Salir
            </button>
          </div>
        </div>
      )}

      {highlightDisconnected && hasConnectivityWarning && !isAdjustingTracing && !pinnedColor && (
        <div className="connectivity-banner" role="status" aria-live="polite">
          <span>⚠ {connectivityDetailText}</span>
          <button
            type="button"
            className="assembly-clear-btn"
            onClick={() => setHighlightDisconnected(false)}
          >
            Ocultar
          </button>
        </div>
      )}

      <canvas
        ref={canvasRef}
        className={`board-canvas ${cursorClass}`}
        aria-label={`Lienzo interactivo de la base ${board.name}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={handlePointerLeave}
        onContextMenu={(e) => e.preventDefault()}
      />

      <div className="canvas-status-pill" aria-live="polite">
        <span className="status-beads">
          <strong>{beadCount}</strong> / {totalPins}
          <span className="status-unit"> cuentas ({occupancyPercent}%)</span>
        </span>
        <span className="status-sep status-dims" aria-hidden="true">
          |
        </span>
        <span className="status-dims">{dimsLabel}</span>
        {hasConnectivityWarning && (
          <>
            <span className="status-sep" aria-hidden="true">
              |
            </span>
            <button
              type="button"
              className={`connectivity-chip ${highlightDisconnected ? 'is-active' : ''}`}
              aria-pressed={highlightDisconnected}
              title={connectivityDetailText}
              onClick={() => setHighlightDisconnected(!highlightDisconnected)}
            >
              ⚠ {connectivityBadgeText}
            </button>
          </>
        )}
      </div>

      <div className="camera-controls" role="group" aria-label="Controles de zoom">
        <button
          type="button"
          className="camera-btn"
          title="Alejar"
          aria-label="Alejar"
          onClick={() =>
            setCamera((prev) =>
              zoomCameraAtPoint(prev, viewport.width / 2, viewport.height / 2, 1 / 1.25),
            )
          }
        >
          −
        </button>
        <span className="camera-zoom-label" title="Nivel de zoom respecto al encuadre">
          {zoomPercent}%
        </span>
        <button
          type="button"
          className="camera-btn"
          title="Acercar"
          aria-label="Acercar"
          onClick={() =>
            setCamera((prev) =>
              zoomCameraAtPoint(prev, viewport.width / 2, viewport.height / 2, 1.25),
            )
          }
        >
          +
        </button>
        <button
          type="button"
          className="camera-btn camera-fit-btn"
          title="Encajar base en pantalla"
          onClick={handleFit}
        >
          Encajar
        </button>
      </div>
    </div>
  );
}
