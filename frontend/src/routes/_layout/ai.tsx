import { createFileRoute } from "@tanstack/react-router"
import {
  AlertTriangle,
  Brain,
  Calendar,
  Camera,
  Loader2,
  Mountain,
  Scan,
  Trash2,
  Upload,
  X,
} from "lucide-react"
import { useRef, useState } from "react"
import ReactMarkdown from "react-markdown"

import { useAIStream } from "@/hooks/useAIStream"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Textarea } from "@/components/ui/textarea"

export const Route = createFileRoute("/_layout/ai")({
  component: AICoachPage,
  head: () => ({ meta: [{ title: "AI Coach - Rock Climber" }] }),
})

/** Resize + compress an image to at most maxPx on its longest side, returning a JPEG Blob. */
async function compressImage(file: File, maxPx = 1920, quality = 0.82): Promise<File> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(url)
      let { width, height } = img
      if (width <= maxPx && height <= maxPx) {
        // Already small enough — still re-encode to JPEG to strip metadata
        quality = Math.min(quality, 0.9)
      }
      const scale = Math.min(1, maxPx / Math.max(width, height))
      width = Math.round(width * scale)
      height = Math.round(height * scale)

      const canvas = document.createElement("canvas")
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext("2d")!
      ctx.drawImage(img, 0, 0, width, height)
      canvas.toBlob(
        (blob) => {
          if (!blob) return reject(new Error("Canvas toBlob failed"))
          resolve(new File([blob], file.name.replace(/\.[^.]+$/, ".jpg"), { type: "image/jpeg" }))
        },
        "image/jpeg",
        quality,
      )
    }
    img.onerror = reject
    img.src = url
  })
}

function StreamingOutput({
  content,
  isStreaming,
  error,
  placeholder,
}: {
  content: string
  isStreaming: boolean
  error: string | null
  placeholder: string
}) {
  if (error) {
    return (
      <div className="rounded-md bg-destructive/10 border border-destructive/20 p-4 text-sm text-destructive">
        {error}
      </div>
    )
  }
  if (!content && !isStreaming) {
    return <p className="text-muted-foreground text-sm italic">{placeholder}</p>
  }
  return (
    <div className="relative">
      <div className="rounded-md border bg-muted/30 p-4 text-sm leading-relaxed min-h-24 prose prose-sm prose-neutral dark:prose-invert max-w-none
        [&_h1]:text-base [&_h1]:font-bold [&_h1]:mt-4 [&_h1]:mb-1
        [&_h2]:text-sm  [&_h2]:font-bold [&_h2]:mt-3 [&_h2]:mb-1
        [&_h3]:text-sm  [&_h3]:font-semibold [&_h3]:mt-2 [&_h3]:mb-0.5
        [&_ul]:list-disc  [&_ul]:pl-5 [&_ul]:my-1
        [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:my-1
        [&_li]:my-0.5
        [&_p]:my-1
        [&_strong]:font-semibold
        [&_code]:bg-muted [&_code]:rounded [&_code]:px-1 [&_code]:py-0.5 [&_code]:text-xs
        [&_hr]:border-border [&_hr]:my-3">
        <ReactMarkdown>{content}</ReactMarkdown>
        {isStreaming && (
          <span className="inline-block w-2 h-4 bg-primary animate-pulse ml-0.5 align-text-bottom" />
        )}
      </div>
    </div>
  )
}

const HOLD_COLORS = [
  { name: "Red",    value: "#ef4444" },
  { name: "Blue",   value: "#3b82f6" },
  { name: "Yellow", value: "#eab308" },
  { name: "Green",  value: "#22c55e" },
  { name: "Purple", value: "#a855f7" },
  { name: "Orange", value: "#f97316" },
  { name: "Pink",   value: "#ec4899" },
  { name: "Teal",   value: "#14b8a6" },
  { name: "Black",  value: "#1f2937" },
  { name: "White",  value: "#e2e8f0" },
]

function ColorSwatch({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (v: string) => void
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <Label className="text-xs text-muted-foreground">{label}</Label>
      <div className="flex gap-1.5 flex-wrap">
        {HOLD_COLORS.map((c) => (
          <button
            key={c.value}
            title={c.name}
            type="button"
            onClick={() => onChange(c.value)}
            className={`w-6 h-6 rounded-full transition-all ${
              value === c.value
                ? "ring-2 ring-offset-2 ring-foreground scale-110"
                : "hover:scale-110 ring-1 ring-border"
            }`}
            style={{ backgroundColor: c.value }}
          />
        ))}
      </div>
    </div>
  )
}

type PlacementMode = "place_start" | "place_end" | "ready" | "path_generated"

function WallRoutePlanner() {
  const { content, isStreaming, error, reset: resetStream, startStreamWithForm } = useAIStream()
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [compressing, setCompressing] = useState(false)
  const [detecting, setDetecting] = useState(false)
  const [detectError, setDetectError] = useState<string | null>(null)
  const [challengeLevel, setChallengeLevel] = useState("moderate")
  const [sessionNotes, setSessionNotes] = useState("")
  const [startColor, setStartColor] = useState("#22c55e")
  const [endColor, setEndColor] = useState("#ef4444")
  const fileInputRef = useRef<HTMLInputElement>(null)
  const imgRef = useRef<HTMLImageElement>(null)
  const svgRef  = useRef<SVGSVGElement>(null)
  const [imgSize, setImgSize] = useState({ w: 0, h: 0 })
  // New state machine
  const [placementMode, setPlacementMode] = useState<PlacementMode>("place_start")
  const [startNode, setStartNode] = useState<{ x: number; y: number } | null>(null)
  const [endNode, setEndNode] = useState<{ x: number; y: number } | null>(null)
  const [pathNodes, setPathNodes] = useState<{ x: number; y: number }[]>([])
  // Drag state
  type DragTarget = { kind: "start" } | { kind: "end" } | { kind: "path"; index: number }
  const [dragging, setDragging] = useState<DragTarget | null>(null)

  const fullReset = () => {
    setImageFile(null); setPreview(null); setImgSize({ w: 0, h: 0 })
    setStartNode(null); setEndNode(null); setPathNodes([])
    setPlacementMode("place_start"); setDetectError(null); setRouteColor(null); resetStream()
  }

  const loadFile = async (file: File) => {
    setCompressing(true)
    try {
      const compressed = await compressImage(file)
      setImageFile(compressed)
      const reader = new FileReader()
      reader.onload = (ev) => setPreview(ev.target?.result as string)
      reader.readAsDataURL(compressed)
      setStartNode(null); setEndNode(null); setPathNodes([])
      setPlacementMode("place_start"); setDetectError(null); setRouteColor(null); resetStream()
    } finally {
      setCompressing(false)
    }
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) loadFile(file)
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    const file = e.dataTransfer.files?.[0]
    if (file) loadFile(file)
  }

  const handleImageLoad = () => {
    if (imgRef.current) {
      setImgSize({ w: imgRef.current.offsetWidth, h: imgRef.current.offsetHeight })
    }
  }

  const getSvgCoords = (e: React.MouseEvent<SVGSVGElement | SVGElement>) => {
    const svg = svgRef.current
    if (!svg) return { x: 0, y: 0 }
    const rect = svg.getBoundingClientRect()
    return {
      x: ((e.clientX - rect.left) / rect.width)  * imgSize.w,
      y: ((e.clientY - rect.top)  / rect.height) * imgSize.h,
    }
  }

  const startNodeDrag = (e: React.MouseEvent, target: DragTarget) => {
    e.stopPropagation()
    e.preventDefault()
    setDragging(target)
  }

  const handleSvgMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!dragging) return
    const { x, y } = getSvgCoords(e)
    if (dragging.kind === "start") setStartNode({ x, y })
    else if (dragging.kind === "end") setEndNode({ x, y })
    else setPathNodes((prev) => prev.map((n, i) => i === dragging.index ? { x, y } : n))
  }

  const handleSvgMouseUp = () => setDragging(null)

  const handleSvgClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (dragging) return  // click fires after mouseup — ignore if we just dragged
    if (placementMode === "place_start") {
      const { x, y } = getSvgCoords(e)
      setStartNode({ x, y }); setPathNodes([]); setPlacementMode("place_end")
    } else if (placementMode === "place_end") {
      const { x, y } = getSvgCoords(e)
      setEndNode({ x, y }); setPathNodes([]); setPlacementMode("ready")
    }
  }

  const [routeColor, setRouteColor] = useState<string | null>(null)

  const handleGeneratePath = async () => {
    if (!imageFile || !startNode || !endNode || detecting) return
    setDetecting(true); setDetectError(null); setPathNodes([])
    try {
      const token = localStorage.getItem("access_token")
      const API_BASE = (import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "")
      const formData = new FormData()
      formData.append("image", imageFile)
      formData.append("preferences", JSON.stringify({ challenge_level: challengeLevel }))
      formData.append("start_x", ((startNode.x / imgSize.w) * 100).toFixed(2))
      formData.append("start_y", ((startNode.y / imgSize.h) * 100).toFixed(2))
      formData.append("end_x",   ((endNode.x   / imgSize.w) * 100).toFixed(2))
      formData.append("end_y",   ((endNode.y   / imgSize.h) * 100).toFixed(2))
      const res = await fetch(`${API_BASE}/api/v1/ai/detect-holds`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      })
      if (!res.ok) {
        const text = await res.text()
        setDetectError(`Path generation failed: ${res.status} ${text}`); return
      }
      const data = await res.json()
      // Use detected route_color to override startColor if Claude identified a specific color
      if (data.route_color && data.route_color !== "unknown") {
        const detected = HOLD_COLORS.find(
          (c) => c.name.toLowerCase() === data.route_color.toLowerCase()
        )
        if (detected) setRouteColor(detected.value)
      }
      const holds: Array<{ id: number; x: number; y: number }> = data.holds ?? []
      const route: number[] = data.route ?? holds.map((h: { id: number }) => h.id)
      const holdMap = Object.fromEntries(holds.map((h) => [h.id, h]))
      const ordered = route.map((id) => holdMap[id]).filter(Boolean).map((h) => ({
        x: (h.x / 100) * imgSize.w,
        y: (h.y / 100) * imgSize.h,
      }))
      setPathNodes(ordered); setPlacementMode("path_generated")
    } catch (e) {
      setDetectError(String(e))
    } finally {
      setDetecting(false)
    }
  }

  const handlePlanRoute = async () => {
    if (!imageFile) return
    const formData = new FormData()
    formData.append("image", imageFile)
    formData.append("preferences", JSON.stringify({
      challenge_level: challengeLevel,
      notes: sessionNotes,
      ...(startNode && { start_pct: { x: (startNode.x / imgSize.w) * 100, y: (startNode.y / imgSize.h) * 100 } }),
      ...(endNode   && { end_pct:   { x: (endNode.x   / imgSize.w) * 100, y: (endNode.y   / imgSize.h) * 100 } }),
      ...(pathNodes.length > 0 && {
        path_pct: pathNodes.map((n) => ({ x: (n.x / imgSize.w) * 100, y: (n.y / imgSize.h) * 100 })),
      }),
    }))
    await startStreamWithForm("/ai/plan-wall-route", formData)
  }

  // After path generation all nodes use the same detected route color (or user's startColor).
  // Before path generation, S uses startColor and F uses endColor for visual distinction.
  const nodeColor = routeColor ?? startColor
  const allNodes = pathNodes.length > 0
    ? pathNodes
    : [startNode, endNode].filter(Boolean) as { x: number; y: number }[]
  const pathD = allNodes.length > 1
    ? "M " + allNodes.map((n) => `${n.x} ${n.y}`).join(" L ")
    : ""
  const svgCursor = placementMode === "place_start" || placementMode === "place_end"
    ? "crosshair" : "default"

  // Instruction banner config
  const bannerConfig = {
    place_start: { dot: startColor, text: "Click your start hold on the wall" },
    place_end:   { dot: endColor,   text: "Now click your end hold" },
    ready:       { dot: null,       text: "Both holds selected — click Generate Path" },
    path_generated: { dot: null,    text: `${pathNodes.length} holds detected — click Plan My Route for a full breakdown` },
  }[placementMode]

  return (
    <div className="flex flex-col gap-4">
      {/* Color pickers */}
      <div className="grid grid-cols-2 gap-4">
        <ColorSwatch label="Start hold color" value={startColor} onChange={setStartColor} />
        <ColorSwatch label="End hold color"   value={endColor}   onChange={setEndColor} />
      </div>

      <div className="rounded-md border-2 border-dashed overflow-hidden">
        {preview ? (
          <div className="flex flex-col gap-0">
            {/* Instruction banner */}
            <div className="flex items-center gap-2 px-3 py-2 bg-muted/50 border-b text-sm font-medium">
              {bannerConfig.dot && (
                <span className="w-3 h-3 rounded-full flex-shrink-0 animate-pulse"
                  style={{ backgroundColor: bannerConfig.dot }} />
              )}
              <span>{bannerConfig.text}</span>
            </div>

            {/* Image + SVG overlay — fit-content container so SVG = exact image pixels, no letterbox */}
            <div className="relative mx-auto" style={{ lineHeight: 0, width: "fit-content", maxWidth: "100%" }}>
              <img
                ref={imgRef}
                src={preview}
                alt="Wall preview"
                className="block select-none"
                style={{ maxHeight: "640px", maxWidth: "100%", display: "block" }}
                onLoad={handleImageLoad}
                draggable={false}
              />

              {imgSize.w > 0 && (
                <svg
                  ref={svgRef}
                  className="absolute inset-0 w-full h-full"
                  viewBox={`0 0 ${imgSize.w} ${imgSize.h}`}
                  onClick={handleSvgClick}
                  onMouseMove={handleSvgMouseMove}
                  onMouseUp={handleSvgMouseUp}
                  onMouseLeave={handleSvgMouseUp}
                  style={{ cursor: dragging ? "grabbing" : svgCursor }}
                >
                  <defs>
                    <marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
                      <path d="M0,0 L0,6 L8,3 z" fill={nodeColor} fillOpacity="0.95" />
                    </marker>
                  </defs>

                  {/* Path line — single route color */}
                  {allNodes.length > 1 && (
                    <>
                      {/* Glow */}
                      <path d={pathD} fill="none" stroke={nodeColor}
                        strokeWidth="10" strokeOpacity="0.15" strokeLinecap="round" strokeLinejoin="round" />
                      {/* Main dashed line */}
                      <path d={pathD} fill="none" stroke={nodeColor}
                        strokeWidth="3" strokeOpacity="0.85" strokeLinecap="round" strokeLinejoin="round"
                        strokeDasharray="10 6" markerEnd="url(#arrow)" />
                    </>
                  )}

                  {/* Render all nodes — transparent fill, draggable */}
                  {allNodes.map((node, i) => {
                    const isStart = i === 0
                    const isEnd   = i === allNodes.length - 1
                    const label   = isStart ? "S" : isEnd ? "F" : String(i + 1)
                    const r = isStart || isEnd ? 18 : 14
                    const color = pathNodes.length > 0
                      ? nodeColor
                      : isStart ? startColor : endColor
                    // Which drag target does this node map to?
                    const dragTarget: DragTarget = pathNodes.length > 0
                      ? isStart ? { kind: "start" } : isEnd ? { kind: "end" } : { kind: "path", index: i }
                      : isStart ? { kind: "start" } : { kind: "end" }
                    return (
                      <g key={i}
                        style={{ cursor: dragging ? "grabbing" : "grab" }}
                        onMouseDown={(e) => startNodeDrag(e as unknown as React.MouseEvent, dragTarget)}
                      >
                        {/* Outer pulse ring */}
                        <circle cx={node.x} cy={node.y} r={r + 8}
                          fill={color} fillOpacity={0.07}
                          stroke={color} strokeWidth={1} strokeOpacity={0.25} />
                        {/* Main transparent circle */}
                        <circle cx={node.x} cy={node.y} r={r}
                          fill={color} fillOpacity={0.20}
                          stroke={color} strokeWidth={2.5} strokeOpacity={0.95}
                          style={{ filter: "drop-shadow(0 1px 5px rgba(0,0,0,0.6))" }} />
                        {/* Dark pill behind label */}
                        <circle cx={node.x} cy={node.y} r={r * 0.58}
                          fill="rgba(0,0,0,0.55)" />
                        {/* Label */}
                        <text x={node.x} y={node.y} textAnchor="middle" dominantBaseline="central"
                          fill="white" fontSize={isStart || isEnd ? "11" : "10"} fontWeight="bold"
                          style={{ userSelect: "none", pointerEvents: "none" }}>
                          {label}
                        </text>
                      </g>
                    )
                  })}
                </svg>
              )}
            </div>

            {/* Controls bar */}
            <div className="w-full border-t bg-muted/40 px-3 py-2 flex flex-wrap items-center gap-2">
              {/* Primary actions */}
              <Button size="sm" className="h-8 px-3 text-xs gap-1.5"
                onClick={handleGeneratePath}
                disabled={!startNode || !endNode || detecting}>
                {detecting
                  ? <Loader2 className="h-3 w-3 animate-spin" />
                  : <Scan className="h-3 w-3" />}
                {detecting ? "Generating…" : "Generate Path"}
              </Button>
              <Button size="sm" variant="secondary" className="h-8 px-3 text-xs gap-1.5"
                onClick={handlePlanRoute}
                disabled={!imageFile || isStreaming}>
                {isStreaming
                  ? <Loader2 className="h-3 w-3 animate-spin" />
                  : <Brain className="h-3 w-3" />}
                {isStreaming ? "Analyzing…" : "Plan My Route"}
              </Button>

              <div className="w-px h-5 bg-border mx-1" />

              {/* Edit controls */}
              <Button variant="ghost" size="sm" className="h-8 px-2 text-xs text-muted-foreground"
                onClick={() => { setStartNode(null); setPathNodes([]); setPlacementMode("place_start") }}>
                Edit Start
              </Button>
              <Button variant="ghost" size="sm" className="h-8 px-2 text-xs text-muted-foreground"
                disabled={!startNode}
                onClick={() => { setEndNode(null); setPathNodes([]); setPlacementMode("place_end") }}>
                Edit End
              </Button>
              {pathNodes.length > 0 && (
                <Button variant="ghost" size="sm" className="h-8 px-2 text-xs text-muted-foreground hover:text-destructive"
                  onClick={() => { setPathNodes([]); setPlacementMode("ready") }}>
                  <Trash2 className="h-3 w-3 mr-1" />Clear Path
                </Button>
              )}
              <Button variant="ghost" size="sm" className="h-8 px-2 text-xs text-muted-foreground ml-auto"
                onClick={fullReset}>
                <X className="h-3 w-3 mr-1" />Remove
              </Button>
            </div>

            {detectError && (
              <p className="text-xs text-destructive px-3 pb-2">{detectError}</p>
            )}
          </div>
        ) : (
          <div
            className="flex flex-col items-center gap-2 py-10 cursor-pointer"
            onDrop={handleDrop}
            onDragOver={(e) => e.preventDefault()}
            onClick={() => !compressing && fileInputRef.current?.click()}
          >
            <div className="rounded-full bg-muted p-3">
              {compressing
                ? <Loader2 className="h-6 w-6 text-muted-foreground animate-spin" />
                : <Camera className="h-6 w-6 text-muted-foreground" />}
            </div>
            <p className="text-sm font-medium">
              {compressing ? "Compressing image…" : "Drop a wall photo here"}
            </p>
            <p className="text-xs text-muted-foreground">or click to browse · JPEG, PNG, WEBP</p>
            <Button variant="outline" size="sm" disabled={compressing}>
              <Upload className="h-4 w-4 mr-2" />Choose Photo
            </Button>
          </div>
        )}
        <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp"
          className="hidden" onChange={handleFileChange} />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="flex flex-col gap-1.5">
          <Label>Challenge Level</Label>
          <Select value={challengeLevel} onValueChange={setChallengeLevel}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="comfortable">Comfortable (easier, technique focus)</SelectItem>
              <SelectItem value="moderate">Moderate (my current level)</SelectItem>
              <SelectItem value="challenging">Challenging (push my limits)</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>Session Notes (optional)</Label>
          <Textarea value={sessionNotes} onChange={(e) => setSessionNotes(e.target.value)}
            placeholder="e.g. warm-up session, focused on footwork" rows={1} />
        </div>
      </div>

      <StreamingOutput
        content={content}
        isStreaming={isStreaming}
        error={error}
        placeholder="Select start and end holds on the wall, generate a path, then click 'Plan My Route' for a move-by-move breakdown."
      />
    </div>
  )
}

function InjuryCheckPanel() {
  const { content, isStreaming, error, startStream } = useAIStream()

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Claude will analyze your recent climbing sessions and alert you to potential injury risks
        based on your training volume, fatigue patterns, and physical limitations.
      </p>
      <Button
        onClick={() => startStream("/ai/injury-check", {})}
        disabled={isStreaming}
        variant="outline"
        className="w-full"
      >
        {isStreaming ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            Analyzing...
          </>
        ) : (
          <>
            <AlertTriangle className="h-4 w-4 mr-2" />
            Run Injury Risk Check
          </>
        )}
      </Button>
      <StreamingOutput
        content={content}
        isStreaming={isStreaming}
        error={error}
        placeholder="Click above to get an AI injury risk assessment based on your last 30 days of sessions."
      />
    </div>
  )
}

function RouteSuggestionsPanel() {
  const { content, isStreaming, error, startStream } = useAIStream()

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Claude will recommend routes from the community database based on your skill level,
        recent climbing history, and personal goals.
      </p>
      <Button
        onClick={() => startStream("/ai/route-suggestions", {})}
        disabled={isStreaming}
        variant="outline"
        className="w-full"
      >
        {isStreaming ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            Generating...
          </>
        ) : (
          <>
            <Mountain className="h-4 w-4 mr-2" />
            Get Route Recommendations
          </>
        )}
      </Button>
      <StreamingOutput
        content={content}
        isStreaming={isStreaming}
        error={error}
        placeholder="Click above to get personalized route recommendations from your community's route database."
      />
    </div>
  )
}

function TrainingPlanPanel() {
  const { content, isStreaming, error, startStream } = useAIStream()

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        Claude will build a personalized 4-week training plan based on your current level,
        grade pyramid, and goals — including finger training, strength work, and recovery.
      </p>
      <Button
        onClick={() => startStream("/ai/training-plan", {})}
        disabled={isStreaming}
        variant="outline"
        className="w-full"
      >
        {isStreaming ? (
          <>
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
            Building plan...
          </>
        ) : (
          <>
            <Calendar className="h-4 w-4 mr-2" />
            Generate Training Plan
          </>
        )}
      </Button>
      <StreamingOutput
        content={content}
        isStreaming={isStreaming}
        error={error}
        placeholder="Click above to generate a personalized 4-week training plan tailored to your climbing level and goals."
      />
    </div>
  )
}

function AICoachPage() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Brain className="h-6 w-6" />
          AI Climbing Coach
        </h1>
        <p className="text-muted-foreground">
          Powered by Claude — upload a wall photo or get personalized coaching advice
        </p>
      </div>

      <Tabs defaultValue="wall-planner">
        <TabsList className="grid grid-cols-4 w-full">
          <TabsTrigger value="wall-planner" className="flex items-center gap-1.5">
            <Camera className="h-4 w-4" />
            <span className="hidden sm:inline">Wall Planner</span>
            <Badge variant="secondary" className="ml-1 text-xs hidden sm:inline-flex">New</Badge>
          </TabsTrigger>
          <TabsTrigger value="injury-check">
            <AlertTriangle className="h-4 w-4 sm:mr-1.5" />
            <span className="hidden sm:inline">Injury Check</span>
          </TabsTrigger>
          <TabsTrigger value="route-suggestions">
            <Mountain className="h-4 w-4 sm:mr-1.5" />
            <span className="hidden sm:inline">Routes</span>
          </TabsTrigger>
          <TabsTrigger value="training-plan">
            <Calendar className="h-4 w-4 sm:mr-1.5" />
            <span className="hidden sm:inline">Training</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="wall-planner">
          <Card>
            <CardHeader>
              <CardTitle>Route Planner — Wall Analysis</CardTitle>
              <CardDescription>
                Upload a photo of a climbing wall and Claude will analyze the holds and suggest
                an optimal route based on your profile and preferences.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <WallRoutePlanner />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="injury-check">
          <Card>
            <CardHeader>
              <CardTitle>Injury Risk Assessment</CardTitle>
              <CardDescription>
                AI analysis of your recent climbing patterns to identify overuse and injury risks.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <InjuryCheckPanel />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="route-suggestions">
          <Card>
            <CardHeader>
              <CardTitle>Route Recommendations</CardTitle>
              <CardDescription>
                Personalized route picks from the community database based on your level and history.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <RouteSuggestionsPanel />
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="training-plan">
          <Card>
            <CardHeader>
              <CardTitle>Training Plan Generator</CardTitle>
              <CardDescription>
                A 4-week structured plan tailored to your current level, goals, and schedule.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <TrainingPlanPanel />
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
