import { useEffect, useRef, useState } from "react"
import { Check, ChevronsRight, RotateCcw, ShieldCheck } from "lucide-react"

export function SlideCaptcha({
  verified,
  disabled,
  onVerify,
  onReset,
}: {
  verified: boolean
  disabled?: boolean
  onVerify: () => void
  onReset?: () => void
}) {
  const trackRef = useRef<HTMLDivElement | null>(null)
  const [dragging, setDragging] = useState(false)
  const [offsetX, setOffsetX] = useState(0)
  const [maxX, setMaxX] = useState(240)
  const startXRef = useRef(0)
  const startTimeRef = useRef(0)

  const HANDLE_W = 44

  useEffect(() => {
    if (!verified) {
      setOffsetX(0)
      setDragging(false)
    }
  }, [verified])

  useEffect(() => {
    const updateMax = () => {
      if (trackRef.current) {
        setMaxX(Math.max(40, trackRef.current.clientWidth - HANDLE_W - 4))
      }
    }
    updateMax()
    window.addEventListener("resize", updateMax)
    return () => window.removeEventListener("resize", updateMax)
  }, [])

  const startDrag = (clientX: number) => {
    if (verified || disabled) return
    if (trackRef.current) {
      setMaxX(Math.max(40, trackRef.current.clientWidth - HANDLE_W - 4))
    }
    setDragging(true)
    startXRef.current = clientX - offsetX
    startTimeRef.current = Date.now()
  }

  const moveDrag = (clientX: number) => {
    if (!dragging || verified) return
    const next = Math.max(0, Math.min(maxX, clientX - startXRef.current))
    setOffsetX(next)
  }

  const endDrag = () => {
    if (!dragging || verified) return
    setDragging(false)
    const elapsed = Date.now() - startTimeRef.current
    if (offsetX >= maxX - 6 && elapsed >= 120) {
      setOffsetX(maxX)
      onVerify()
    } else {
      setOffsetX(0)
    }
  }

  useEffect(() => {
    if (!dragging) return
    const onMouseMove = (e: MouseEvent) => moveDrag(e.clientX)
    const onMouseUp = () => endDrag()
    const onTouchMove = (e: TouchEvent) => {
      if (e.touches[0]) moveDrag(e.touches[0].clientX)
    }
    const onTouchEnd = () => endDrag()
    window.addEventListener("mousemove", onMouseMove)
    window.addEventListener("mouseup", onMouseUp)
    window.addEventListener("touchmove", onTouchMove, { passive: true })
    window.addEventListener("touchend", onTouchEnd)
    return () => {
      window.removeEventListener("mousemove", onMouseMove)
      window.removeEventListener("mouseup", onMouseUp)
      window.removeEventListener("touchmove", onTouchMove)
      window.removeEventListener("touchend", onTouchEnd)
    }
  })

  const progressWidth = verified ? "100%" : `${Math.min(100, ((offsetX + HANDLE_W / 2) / (maxX + HANDLE_W)) * 100)}%`

  return (
    <div
      ref={trackRef}
      className={`relative h-11 w-full select-none overflow-hidden rounded-xl border transition-colors ${
        verified
          ? "border-emerald-500/40 bg-emerald-500/10"
          : "border-border bg-secondary/40 hover:border-primary/40"
      }`}
    >
      {/* 进度高亮层 */}
      <div
        className={`absolute inset-y-0 left-0 transition-all ${
          dragging ? "duration-0" : "duration-300"
        } ${verified ? "bg-emerald-500/15" : "bg-primary/15"}`}
        style={{ width: progressWidth }}
      />

      {/* 居中提示文案 */}
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs font-medium tracking-wide">
        {verified ? (
          <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
            <ShieldCheck className="h-4 w-4" />
            安全验证已通过
          </span>
        ) : (
          <span className="text-muted-foreground">按住滑块向右拖动完成安全验证</span>
        )}
      </div>

      {/* 滑块手柄 */}
      <div
        role="slider"
        aria-label="向右滑动验证"
        aria-valuenow={Math.round((offsetX / maxX) * 100)}
        tabIndex={0}
        onMouseDown={(e) => startDrag(e.clientX)}
        onTouchStart={(e) => {
          if (e.touches[0]) startDrag(e.touches[0].clientX)
        }}
        style={{
          width: `${HANDLE_W}px`,
          transform: `translateX(${verified ? maxX : offsetX}px)`,
        }}
        className={`absolute top-0.5 left-0.5 bottom-0.5 flex items-center justify-center rounded-[10px] shadow-sm transition-transform ${
          dragging ? "duration-0 scale-[1.02]" : "duration-300"
        } ${
          verified
            ? "bg-emerald-500 text-white cursor-default"
            : "bg-background border border-border text-primary hover:bg-primary hover:text-primary-foreground cursor-grab active:cursor-grabbing"
        }`}
      >
        {verified ? <Check className="h-4 w-4 stroke-[2.5]" /> : <ChevronsRight className="h-5 w-5" />}
      </div>

      {/* 已通过时允许手动重置 */}
      {verified && onReset && (
        <button
          type="button"
          onClick={onReset}
          title="重新验证"
          className="absolute right-12 top-1/2 -translate-y-1/2 p-1 text-emerald-600/70 hover:text-emerald-600"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  )
}
